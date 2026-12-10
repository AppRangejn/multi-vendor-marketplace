# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
RUN npm install -g npm@11
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
ENV API_UPSTREAM=http://api:3000 \
    DNS_RESOLVER=127.0.0.11 \
    NGINX_ENVSUBST_FILTER=^(API_UPSTREAM|DNS_RESOLVER)$
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
COPY docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
