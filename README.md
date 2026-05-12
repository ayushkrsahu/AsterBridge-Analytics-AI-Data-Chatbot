# AsterBridge Analytics AI Data Chatbot POC

This is a full-stack proof of concept for an AI-powered analytics chatbot.

The app lets a user ask a plain-English data question, sends the live Cube semantic schema to Groq, asks Groq to generate a Cube JSON query, runs that query through Cube, and renders the result as a chart.

## Stack

- React
- Recharts
- Axios
- Cube Core
- PostgreSQL
- Groq API
- Docker Compose

## Architecture

```text
User question
  -> React chatbot
  -> Groq generates Cube JSON query from Cube /meta schema
  -> Cube /load API
  -> PostgreSQL orders table
  -> Recharts visualization
```

PostgreSQL stores the data. Cube is the semantic layer that exposes measures and dimensions such as:

- `orders.total_revenue`
- `orders.order_count`
- `orders.total_quantity`
- `orders.average_revenue`
- `orders.product`
- `orders.category`
- `orders.region`
- `orders.order_date`

## Setup

Install frontend dependencies:

```powershell
npm install
```

Paste your Groq API key into `src/App.js`:

```js
const GROQ_KEY = "PASTE_YOUR_GROQ_API_KEY_HERE";
```

Start Postgres, load sample data, and start Cube:

```powershell
.\scripts\start_full_stack.ps1
```

Start the frontend:

```powershell
npm run dev -- --port 5173
```

Open:

```text
http://localhost:5173
```

## Useful Endpoints

Cube metadata:

```text
http://localhost:4000/cubejs-api/v1/meta
```

Cube API token:

```text
Bearer mysecretkey123
```

Docker Postgres:

```text
Host: 127.0.0.1
Port: 55432
Database: asterbridge
User: postgres
Password: postgres
Table: public.orders
```

## Sample Questions

- Show me revenue by product
- Revenue trend over time
- Orders by region
- Revenue by category

## Dataset

The sample data is public SuperStore-style retail data mapped into a fictional company POC.

Source: https://github.com/nileshiq/SuperStore-Dataset-2019-2022
