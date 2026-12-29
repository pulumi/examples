# Builds the archive of the function for Azure Functions on Linux.
#
# Keep Oracle Linux 8 (`ol8`): a native program does not start on a system whose C library (glibc) is older
# than the one it was built with. Oracle Linux 8 has glibc 2.28, and the Linux Consumption plan has 2.31.
FROM ghcr.io/graalvm/native-image-community:25i6-ol8 AS build
# The start script of Gradle uses `xargs`.
RUN microdnf install -y findutils
COPY --from=gradle:9-jdk25 /opt/gradle /opt/gradle

# The archive gets its name from this folder.
WORKDIR /azure-java-function-graal-spring
COPY settings.gradle ./
COPY infra/build.gradle infra/
COPY app/build.gradle app/
COPY app/src app/src
RUN /opt/gradle/bin/gradle --no-daemon app:packageDistribution

# `docker build --output` writes the files of this stage to a folder.
FROM scratch
COPY --from=build /azure-java-function-graal-spring/app/build/dist/ /
