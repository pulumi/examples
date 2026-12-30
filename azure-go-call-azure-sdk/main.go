// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

package main

import (
	"context"
	"fmt"

	"github.com/Azure/azure-sdk-for-go/sdk/azcore"
	"github.com/Azure/azure-sdk-for-go/sdk/azcore/policy"
	"github.com/Azure/azure-sdk-for-go/sdk/resourcemanager/authorization/armauthorization/v2"
	"github.com/pulumi/pulumi-azure-native-sdk/authorization/v3"
	"github.com/pulumi/pulumi-azure-native-sdk/containerregistry/v3"
	"github.com/pulumi/pulumi-azure-native-sdk/resources/v3"
	"github.com/pulumi/pulumi/sdk/v3/go/pulumi"
)

func main() {
	pulumi.Run(func(ctx *pulumi.Context) error {
		// Create an Azure Resource Group
		resourceGroup, err := resources.NewResourceGroup(ctx, "resourceGroup", nil)
		if err != nil {
			return err
		}

		registry, err := containerregistry.NewRegistry(ctx, "registry", &containerregistry.RegistryArgs{
			ResourceGroupName: resourceGroup.Name,
			Sku:               containerregistry.SkuArgs{Name: pulumi.String("Basic")},
			AdminUserEnabled:  pulumi.Bool(true),
		})
		if err != nil {
			return err
		}

		clientConfig, err := authorization.GetClientConfig(ctx)
		if err != nil {
			return err
		}
		currentPrincipal := clientConfig.ObjectId

		roleDef, err := getRoleIdByName(ctx, "AcrPull", "")
		if err != nil {
			return err
		}
		_, err = authorization.NewRoleAssignment(ctx, "access-from-cluster", &authorization.RoleAssignmentArgs{
			PrincipalId:      pulumi.String(currentPrincipal),
			PrincipalType:    pulumi.String(authorization.PrincipalTypeServicePrincipal), // adjust the type if you are running as a user
			RoleDefinitionId: pulumi.String(*roleDef),
			Scope:            registry.ID(),
		})
		if err != nil {
			return err
		}

		return nil
	})
}

// tokenCredential gives the token of the Pulumi provider to the clients of the Azure SDK.
type tokenCredential struct {
	token string
}

func (c tokenCredential) GetToken(ctx context.Context, options policy.TokenRequestOptions) (azcore.AccessToken, error) {
	return azcore.AccessToken{Token: c.token}, nil
}

func getRoleDefinitionsClient(ctx *pulumi.Context) (*armauthorization.RoleDefinitionsClient, error) {
	token, err := authorization.GetClientToken(ctx, nil)
	if err != nil {
		return nil, err
	}
	// Note: reuse the credentials and/or the client in case your scenario needs
	// multiple calls to Azure SDKs.
	return armauthorization.NewRoleDefinitionsClient(tokenCredential{token: token.Token}, nil)
}

func getRoleIdByName(ctx *pulumi.Context, roleName string, scope string) (*string, error) {
	client, err := getRoleDefinitionsClient(ctx)
	if err != nil {
		return nil, err
	}
	filter := fmt.Sprintf("roleName eq '%s'", roleName)
	pager := client.NewListPager(scope, &armauthorization.RoleDefinitionsClientListOptions{Filter: &filter})
	var roles []*armauthorization.RoleDefinition
	for pager.More() {
		page, err := pager.NextPage(context.Background())
		if err != nil {
			return nil, err
		}
		roles = append(roles, page.Value...)
	}
	if len(roles) == 0 {
		return nil, fmt.Errorf("role %q not found at scope %q", roleName, scope)
	}
	if len(roles) > 1 {
		return nil, fmt.Errorf("too many roles %q found at scope %q. Found: %d", roleName, scope, len(roles))
	}
	return roles[0].ID, nil
}
