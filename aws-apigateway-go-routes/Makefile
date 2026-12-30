all: build_authorizer build_handler

build_authorizer:
	rm -rf ./bin/authorizer
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o ./bin/authorizer/bootstrap ./authorizer/handler.go
	zip -j ./bin/authorizer.zip ./bin/authorizer/bootstrap

build_handler:
	rm -rf ./bin/handler
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o ./bin/handler/bootstrap ./handler/handler.go
	zip -j ./bin/handler.zip ./bin/handler/bootstrap
