FROM mongo:8.0@sha256:409c6c0c62512e19f2b24460e17d5114ed147d555ef4b782d72c902cb816c81c

WORKDIR /

EXPOSE 27017

ADD database /database

CMD [ "/database/startDatabase.sh" ]
