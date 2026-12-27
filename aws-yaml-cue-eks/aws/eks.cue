package eks

#EksCluster: {
	type: "eks:Cluster"
	properties: {
		authenticationMode: "API"
		instanceType:       *"t3.medium" | "t2.medium"
		desiredCapacity:    int | *2
		minSize:            int | *1
		maxSize:            int | *2
	}
}
