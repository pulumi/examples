FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

WORKDIR /

EXPOSE 3000

ADD client/package.json /client/package.json

RUN cd client && npm install

ADD client /client

RUN cd client && npm run build

CMD [ "/client/startClient.sh" ]
