# Use the official lightweight Ruby image.
FROM ruby:3.4-slim@sha256:99bc83f8c9df265e93b92afda71c3a01af9e826b51208383c48619c1e57ef109

# Install production dependencies.
WORKDIR /usr/src/app
COPY Gemfile Gemfile.lock ./
ENV BUNDLE_FROZEN=true
RUN bundle install

# Copy local code to the container image.
COPY . ./

# In development mode, its default, Sinatra rejects the host names of Cloud Run.
ENV APP_ENV=production

# Run the web service on container startup.
CMD ["ruby", "./app.rb"]
