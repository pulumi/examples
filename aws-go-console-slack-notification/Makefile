build::
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o ./handler/dist/bootstrap ./handler/handler.go
	zip -j ./handler/dist/handler.zip ./handler/dist/bootstrap
