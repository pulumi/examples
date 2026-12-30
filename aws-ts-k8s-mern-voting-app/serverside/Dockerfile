FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

WORKDIR /

EXPOSE 5000

ADD server /server

RUN cd server && npm install

CMD [ "/server/startServer.sh" ]
