# The SDK runs on the platform of your computer, because .NET does not support emulation with QEMU.
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS build
WORKDIR /app/src

# First restore dependencies so app changes are faster.
COPY *.csproj .
RUN dotnet restore

# Next copy the rest of the app and build it.
COPY * ./
RUN dotnet publish -c release -o /app/bin --no-restore

# Create a new, smaller image stage, that just runs the DLL.
FROM mcr.microsoft.com/dotnet/aspnet:10.0@sha256:482bca7e7729e4a3231f67968b91a9ae167943e8d9f1c9b3e8f4ec0216c3afeb
WORKDIR /app
COPY --from=build /app/bin ./

# Listen on port 80, where the load balancer sends the requests. The image's default is 8080.
ENV ASPNETCORE_HTTP_PORTS=80
ENTRYPOINT [ "dotnet", "aws-cs-fargate.dll" ]
