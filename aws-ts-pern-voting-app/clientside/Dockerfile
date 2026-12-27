FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202

WORKDIR /client

EXPOSE 3000

# `serve` hosts the production build produced below.
RUN npm install --global serve

COPY client/package.json /client/package.json

RUN npm install

COPY client /client

RUN npm run build

CMD [ "/client/startClient.sh" ]
