FROM node:22-slim

WORKDIR /app/server
COPY server/ .
RUN npm install && npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "run", "start:deploy"]
