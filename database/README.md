# AsterBridge Analytics Postgres Sample Data

This creates a local `public.orders` table for the AsterBridge Analytics AI data chatbot POC.

The loader downloads a public SuperStore-style sales CSV from GitHub and maps it into the Cube-friendly fields. A copy is already saved at `database/data/superstore_dataset.csv`.

- `product`
- `category`
- `region`
- `order_date`
- `quantity`
- `revenue`

## Load The Data

Run this from the project root:

```powershell
.\database\load_sample_orders.ps1 -Database asterbridge -User postgres -HostName localhost -Port 5432
```

If your local Postgres needs a password, set it first:

```powershell
.\database\load_sample_orders.ps1 -Database asterbridge -User postgres -Password "your_postgres_password"
```

If you use the included Docker Compose stack, Postgres is exposed on host port `55432` and Cube connects to it internally.

## Cube SQL Table

Point the Cube `orders` cube at:

```sql
public.orders
```

A matching Cube model is included at `cube/model/orders.yml`.

The chatbot expects these Cube members:

- Measures: `orders.total_revenue`, `orders.order_count`, `orders.total_quantity`, `orders.average_revenue`
- Dimensions: `orders.product`, `orders.category`, `orders.region`, `orders.order_date`

## Source Dataset

Source: `https://github.com/nileshiq/SuperStore-Dataset-2019-2022`

The imported file has 9,994 sales rows from 2019-2022 across Office Supplies, Furniture, and Technology categories.
