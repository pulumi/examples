from dataclasses import dataclass
from typing import Sequence

import pulumi
import pulumi_aws as aws
import pulumi_awsx as awsx


@dataclass
class SpokeVpcArgs:
    vpc_cidr_block: str
    tgw_id: pulumi.Input[str]
    tgw_route_table_id: pulumi.Input[str]


class SpokeVpc(pulumi.ComponentResource):
    def __init__(self, name: str, args: SpokeVpcArgs, opts: pulumi.ResourceOptions = None) -> None:
        super().__init__("awsAdvancedNetworking:index:SpokeVpc", name, None, opts)

        self._name = name
        self._args = args

        # Spoke VPCs don't have a need for public subnets because all egress to the
        # internet will flow through the TGW and out the inspection VPC.
        self.vpc = awsx.ec2.Vpc(
            f"{self._name}-vpc",
            awsx.ec2.VpcArgs(
                cidr_block=args.vpc_cidr_block,
                subnet_specs=[
                    # We specify ISOLATED as the following subnet type because we do
                    # have NAT gateways to which to route traffic. (A route to a NAT
                    # gateway is what distinguishes PRIVATE from ISOLATED.)
                    #
                    # We will add a route for egress to the internet later on that
                    # goes to the TGW. In practice, these subnets will behave like
                    # private subnets - it's just that the NAT Gateway is in our hub
                    # VPC as opposed to this VPC.
                    awsx.ec2.SubnetSpecArgs(
                        name="private",
                        cidr_mask=28,
                        type=awsx.ec2.SubnetType.ISOLATED,
                    ),
                    awsx.ec2.SubnetSpecArgs(
                        name="tgw",
                        cidr_mask=28,
                        type=awsx.ec2.SubnetType.ISOLATED,
                    ),
                ],
                nat_gateways=awsx.ec2.NatGatewayConfigurationArgs(
                    strategy=awsx.ec2.NatGatewayStrategy.NONE,
                ),
                enable_dns_hostnames=True,
                enable_dns_support=True,
                subnet_strategy=awsx.ec2.SubnetAllocationStrategy.AUTO,
            ),
            pulumi.ResourceOptions(
                parent=self,
            ),
        )

        # The AWSX VPC creates the subnets one AZ after the other, and in each
        # AZ in the order of subnet_specs. Since we have 3 AZs (the default)
        # and two specs ("private" then "tgw"), isolated_subnet_ids contains
        # 6 IDs: indices 0, 2, and 4 are "private" subnets, indices 1, 3, and
        # 5 are "tgw".
        #
        # We extract them into lists of known length so that we can create
        # resources without using apply(), which is bad practice because the
        # pulumi preview output would not necessarily match the pulumi up
        # behavior.
        tgw_subnet_ids = [
            self.vpc.isolated_subnet_ids.apply(lambda x: x[1]),
            self.vpc.isolated_subnet_ids.apply(lambda x: x[3]),
            self.vpc.isolated_subnet_ids.apply(lambda x: x[5]),
        ]

        self.tgw_attachment = aws.ec2transitgateway.VpcAttachment(
            f"{name}-tgw-vpc-attachment",
            aws.ec2transitgateway.VpcAttachmentArgs(
                transit_gateway_id=args.tgw_id,
                subnet_ids=tgw_subnet_ids,
                vpc_id=self.vpc.vpc_id,
                transit_gateway_default_route_table_association=False,
                transit_gateway_default_route_table_propagation=False,
                tags={
                    "Name": f"{name}",
                },
            ),
            # We can only have one attachment per VPC, so we need to tell Pulumi
            # explicitly to delete the old one before creating a new one:
            pulumi.ResourceOptions(
                delete_before_replace=True,
                depends_on=[self.vpc],
                parent=self,
            ),
        )

        aws.ec2transitgateway.RouteTableAssociation(
            f"{name}-tgw-route-table-assoc",
            aws.ec2transitgateway.RouteTableAssociationArgs(
                transit_gateway_attachment_id=self.tgw_attachment.id,
                transit_gateway_route_table_id=self._args.tgw_route_table_id,
            ),
            pulumi.ResourceOptions(
                parent=self,
            ),
        )

        aws.ec2transitgateway.RouteTablePropagation(
            f"{name}-tgw-route-table-propagation",
            aws.ec2transitgateway.RouteTablePropagationArgs(
                transit_gateway_attachment_id=self.tgw_attachment.id,
                transit_gateway_route_table_id=self._args.tgw_route_table_id,
            ),
            pulumi.ResourceOptions(
                parent=self,
            ),
        )

        private_subnet_ids = [
            self.vpc.isolated_subnet_ids.apply(lambda x: x[0]),
            self.vpc.isolated_subnet_ids.apply(lambda x: x[2]),
            self.vpc.isolated_subnet_ids.apply(lambda x: x[4]),
        ]
        self.workload_subnet_ids = private_subnet_ids

        self._create_vpc_endpoints(private_subnet_ids)
        self._create_routes(private_subnet_ids)

    def _create_vpc_endpoints(self, subnet_ids: Sequence[pulumi.Input[str]]):
        vpc_endpoint_sg = aws.ec2.SecurityGroup(
            f"{self._name}-vpc-endpoint-sg",
            aws.ec2.SecurityGroupArgs(
                vpc_id=self.vpc.vpc_id,
                ingress=[
                    aws.ec2.SecurityGroupEgressArgs(
                        cidr_blocks=["0.0.0.0/0"],
                        description="Allow everything",
                        protocol="-1",
                        from_port=0,
                        to_port=0,
                    ),
                ],
                egress=[
                    aws.ec2.SecurityGroupEgressArgs(
                        cidr_blocks=["0.0.0.0/0"],
                        description="Allow everything",
                        protocol="-1",
                        from_port=0,
                        to_port=0,
                    ),
                ],
                tags={"Name": f"{self._name}-vpc-endpoint-sg"},
            ),
            pulumi.ResourceOptions(
                parent=self,
            ),
        )

        for service in ["ec2messages", "ssmmessages", "ssm"]:
            aws.ec2.VpcEndpoint(
                f"{self._name}-endpoint-{service}",
                aws.ec2.VpcEndpointArgs(
                    vpc_id=self.vpc.vpc_id,
                    service_name=f"com.amazonaws.{aws.config.region}.{service}",
                    private_dns_enabled=True,
                    security_group_ids=[vpc_endpoint_sg.id],
                    vpc_endpoint_type="Interface",
                    tags={"Name": f"{self._name}-{service}"},
                    subnet_ids=subnet_ids,
                ),
                pulumi.ResourceOptions(
                    parent=self,
                ),
            )

    def _create_routes(
        self,
        private_subnet_ids: Sequence[pulumi.Input[str]],
    ):

        for i, subnet_id in enumerate(private_subnet_ids):
            route_table = aws.ec2.get_route_table_output(
                subnet_id=subnet_id,
            )

            # Direct egress for anything outside this VPC to the Transit Gateway:
            aws.ec2.Route(
                f"spoke{self._name}-tgw-route-{i}",
                aws.ec2.RouteArgs(
                    route_table_id=route_table.id,
                    destination_cidr_block="0.0.0.0/0",
                    transit_gateway_id=self._args.tgw_id,
                ),
                pulumi.ResourceOptions(
                    depends_on=[self.tgw_attachment],
                    parent=self,
                ),
            )

        self.register_outputs({"vpc": self.vpc, "workload_subnet_ids": self.workload_subnet_ids})
