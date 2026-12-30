FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f as build
WORKDIR /app
COPY package*.json .
RUN npm install --omit=dev
COPY index.js .
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY --from=build /app .
EXPOSE 80
CMD [ "npm", "start" ]