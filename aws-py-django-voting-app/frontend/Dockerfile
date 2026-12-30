FROM ubuntu:24.04@sha256:541f4bc68ba6724c7bbf055e3f8e9fd1be134f690a5521a22e7904249ed82f09

WORKDIR /

EXPOSE 80

RUN apt-get update && \
    apt install -y gcc pkg-config python3-dev python3-venv libmysqlclient-dev

ADD requirements.txt /

# Ubuntu does not let pip install packages outside of a virtual environment
RUN python3 -m venv /venv
ENV PATH="/venv/bin:$PATH"

RUN pip3 install -r requirements.txt

ADD mysite /mysite

# The debug mode is off. Without it, this server sends the style sheets of the admin pages only with --insecure
CMD [ "python3", "/mysite/manage.py", "runserver", "--insecure", "0.0.0.0:80" ]
