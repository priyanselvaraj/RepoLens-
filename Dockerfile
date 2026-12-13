FROM node:24-alpine

WORKDIR /app
COPY package.json ./
COPY backend ./backend
COPY frontend ./frontend
COPY benchmarks ./benchmarks

RUN npm --prefix frontend install && npm run frontend:build

EXPOSE 4173
CMD ["node", "backend/src/cli.ts", "serve", "/app", "--port", "4173"]
