FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

WORKDIR /server

EXPOSE 5000

COPY server/package.json /server/package.json

RUN npm install

COPY server /server

CMD [ "/server/startServer.sh" ]
