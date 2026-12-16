FROM node:24-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY . .
ENV TZ=Asia/Dhaka
EXPOSE 3000
USER node
CMD ["node","server.js"]
