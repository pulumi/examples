FROM ruby:3.4.13@sha256:91a3d72825fc895c2dc4a3216a5c354e67a6989ae1d009229bb6904d25ac9bf0
RUN apt-get update -qq && apt-get install -y build-essential libpq-dev
RUN mkdir /myapp
WORKDIR /myapp
COPY Gemfile /myapp/Gemfile
COPY Gemfile.lock /myapp/Gemfile.lock
RUN bundle install
COPY . /myapp
CMD ["/myapp/start"]
