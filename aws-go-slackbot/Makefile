build::
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o ./handler/bootstrap ./handler/handler.go
	rm -f ./handler/handler.zip
	zip -j ./handler/handler.zip ./handler/bootstrap
