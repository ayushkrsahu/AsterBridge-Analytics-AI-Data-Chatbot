import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const GROQ_KEY = "PASTE_YOUR_GROQ_API_KEY_HERE";

const CUBE_API_URL = "http://localhost:4000/cubejs-api/v1";
const CUBE_TOKEN = "mysecretkey123";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.3-70b-versatile";
const CHART_COLORS = [
  "#2e75b6",
  "#1e3a5f",
  "#4aa3df",
  "#a8c4de",
  "#6c9ab5",
  "#d6e4f0",
];

const SAMPLE_QUESTIONS = [
  "Show me revenue by product",
  "Revenue trend over time",
  "Orders by region",
  "Revenue by category",
];

const cubeClient = axios.create({
  baseURL: CUBE_API_URL,
  headers: {
    Authorization: `Bearer ${CUBE_TOKEN}`,
  },
});

function cleanGroqJson(content) {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();

  const objectStart = cleaned.indexOf("{");
  const objectEnd = cleaned.lastIndexOf("}");

  if (objectStart >= 0 && objectEnd > objectStart) {
    return cleaned.slice(objectStart, objectEnd + 1);
  }

  return cleaned;
}

function compactSchema(meta) {
  if (!meta?.cubes) {
    return meta;
  }

  return {
    cubes: meta.cubes.map((cube) => ({
      name: cube.name,
      title: cube.title,
      measures: (cube.measures || []).map((measure) => ({
        name: measure.name,
        title: measure.title,
        type: measure.type,
      })),
      dimensions: (cube.dimensions || [])
        .filter((dimension) => dimension.public !== false && dimension.isVisible !== false)
        .map((dimension) => ({
          name: dimension.name,
          title: dimension.title,
          type: dimension.type,
        })),
    })),
  };
}

function getTimeDimensionKeys(query, row) {
  return (query.timeDimensions || [])
    .map((timeDimension) => {
      const dimension = timeDimension.dimension;
      const exactKey = timeDimension.granularity
        ? `${dimension}.${timeDimension.granularity}`
        : dimension;

      if (Object.prototype.hasOwnProperty.call(row, exactKey)) {
        return exactKey;
      }

      return Object.keys(row).find((key) => key.startsWith(`${dimension}.`)) || dimension;
    })
    .filter(Boolean);
}

function formatLabel(value) {
  if (value === null || value === undefined || value === "") {
    return "Unknown";
  }

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Intl.DateTimeFormat("en", {
      month: "short",
      year: "numeric",
    }).format(new Date(value));
  }

  return String(value);
}

function formatNumber(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return value ?? "";
  }

  return new Intl.NumberFormat("en", {
    maximumFractionDigits: number % 1 === 0 ? 0 : 2,
  }).format(number);
}

function normalizeChartData(data, query) {
  if (!Array.isArray(data) || data.length === 0) {
    return {
      rows: [],
      isSingleNumber: false,
      singleValue: null,
      labelKey: "label",
      valueKeys: [],
    };
  }

  const firstRow = data[0];
  const measures = query.measures || [];
  const dimensions = query.dimensions || [];
  const timeKeys = getTimeDimensionKeys(query, firstRow);
  const labelSourceKey = [...timeKeys, ...dimensions].find((key) =>
    Object.prototype.hasOwnProperty.call(firstRow, key)
  );

  const rows = data.map((row, index) => {
    const normalized = {
      label: labelSourceKey ? formatLabel(row[labelSourceKey]) : "Total",
      rawLabel: labelSourceKey ? row[labelSourceKey] : index,
    };

    measures.forEach((measure) => {
      normalized[measure] = Number(row[measure] ?? 0);
    });

    return normalized;
  });

  const isSingleNumber =
    data.length === 1 &&
    measures.length === 1 &&
    dimensions.length === 0 &&
    (query.timeDimensions || []).length === 0;

  return {
    rows,
    isSingleNumber,
    singleValue: isSingleNumber ? rows[0][measures[0]] : null,
    labelKey: "label",
    valueKeys: measures,
  };
}

function chooseChartType(requestedType, query) {
  const normalizedType = String(requestedType || "").toLowerCase();
  const hasTimeDimension = (query.timeDimensions || []).length > 0;

  if (["bar", "line", "pie"].includes(normalizedType)) {
    return normalizedType;
  }

  return hasTimeDimension ? "line" : "bar";
}

function buildSystemPrompt(schema) {
  return `You are an analytics assistant that converts user questions into Cube REST API JSON queries.

Use ONLY the metrics and dimensions in this Cube schema:
${JSON.stringify(schema, null, 2)}

Return ONLY a valid JSON object. No markdown, no explanation, no comments.

The JSON object must follow this structure:
{
  "measures": ["cube.measureName"],
  "dimensions": ["cube.dimensionName"],
  "timeDimensions": [{"dimension": "cube.timeDimension", "granularity": "month"}],
  "limit": 20,
  "chartType": "bar or line or pie"
}

Rules:
- Use fully qualified Cube member names exactly as they appear in the schema.
- Use measures for numeric values and dimensions for categorical grouping.
- Use a timeDimensions entry with granularity "month" for trends over time.
- Use an empty dimensions array for a single-number total.
- Use an empty timeDimensions array unless the user asks about dates, time, trends, or months.
- Pick chartType "bar" for categorical comparisons, "line" for time series, and "pie" for breakdowns, shares, or percentages.
- Keep limit at 20 unless the user explicitly asks for fewer results.`;
}

function ChartRenderer({ chart }) {
  const { chartType, data, valueKeys } = chart;
  const primaryValueKey = valueKeys[0];

  if (!data.length) {
    return <div className="empty-state">No data came back for that question.</div>;
  }

  if (chart.isSingleNumber) {
    return (
      <div className="single-number">
        <div className="single-number-label">{primaryValueKey}</div>
        <div className="single-number-value">{formatNumber(chart.singleValue)}</div>
      </div>
    );
  }

  if (chartType === "pie") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey={primaryValueKey}
            nameKey="label"
            outerRadius="78%"
            innerRadius="42%"
            paddingAngle={2}
            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
          >
            {data.map((entry, index) => (
              <Cell key={entry.label} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value) => formatNumber(value)} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (chartType === "line") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 20, right: 28, left: 4, bottom: 22 }}>
          <CartesianGrid stroke="#d6e4f0" strokeDasharray="4 4" />
          <XAxis dataKey="label" tick={{ fill: "#1e3a5f", fontSize: 12 }} />
          <YAxis tick={{ fill: "#1e3a5f", fontSize: 12 }} tickFormatter={formatNumber} />
          <Tooltip formatter={(value) => formatNumber(value)} />
          {valueKeys.map((valueKey, index) => (
            <Line
              key={valueKey}
              type="monotone"
              dataKey={valueKey}
              stroke={CHART_COLORS[index % CHART_COLORS.length]}
              strokeWidth={3}
              dot={{ r: 3 }}
              activeDot={{ r: 6 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 20, right: 28, left: 4, bottom: 22 }}>
        <CartesianGrid stroke="#d6e4f0" strokeDasharray="4 4" />
        <XAxis dataKey="label" tick={{ fill: "#1e3a5f", fontSize: 12 }} />
        <YAxis tick={{ fill: "#1e3a5f", fontSize: 12 }} tickFormatter={formatNumber} />
        <Tooltip formatter={(value) => formatNumber(value)} />
        {valueKeys.map((valueKey, index) => (
          <Bar
            key={valueKey}
            dataKey={valueKey}
            fill={CHART_COLORS[index % CHART_COLORS.length]}
            radius={[4, 4, 0, 0]}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

function App() {
  const [schema, setSchema] = useState(null);
  const [cubeStatus, setCubeStatus] = useState({
    state: "checking",
    message: "Checking Cube...",
  });
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Ask a data question and I’ll turn it into a Cube query.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [chart, setChart] = useState(null);
  const messagesEndRef = useRef(null);

  const schemaForPrompt = useMemo(() => compactSchema(schema), [schema]);

  useEffect(() => {
    async function fetchCubeSchema() {
      try {
        const response = await cubeClient.get("/meta");
        setSchema(response.data);
        setCubeStatus({
          state: "connected",
          message: "Cube connected",
        });
      } catch (error) {
        setCubeStatus({
          state: "error",
          message: "Cube unavailable",
        });
        setMessages((currentMessages) => [
          ...currentMessages,
          {
            role: "assistant",
            content:
              "I could not connect to Cube on port 4000. Start Cube locally and refresh this page.",
          },
        ]);
      }
    }

    fetchCubeSchema();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  async function askGroq(question) {
    if (!GROQ_KEY || GROQ_KEY === "PASTE_YOUR_GROQ_API_KEY_HERE") {
      throw new Error("Add your Groq API key to the GROQ_KEY constant at the top of App.js.");
    }

    const response = await axios.post(
      GROQ_API_URL,
      {
        model: GROQ_MODEL,
        temperature: 0.1,
        messages: [
          {
            role: "system",
            content: buildSystemPrompt(schemaForPrompt),
          },
          {
            role: "user",
            content: question,
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${GROQ_KEY}`,
          "Content-Type": "application/json",
        },
      }
    );

    const content = response.data?.choices?.[0]?.message?.content || "";
    const parsedQuery = JSON.parse(cleanGroqJson(content));

    return {
      ...parsedQuery,
      measures: parsedQuery.measures || [],
      dimensions: parsedQuery.dimensions || [],
      timeDimensions: parsedQuery.timeDimensions || [],
      limit: parsedQuery.limit || 20,
      chartType: chooseChartType(parsedQuery.chartType, parsedQuery),
    };
  }

  async function handleQuestion(question) {
    const trimmedQuestion = question.trim();

    if (!trimmedQuestion || isThinking) {
      return;
    }

    setInput("");
    setIsThinking(true);
    setMessages((currentMessages) => [
      ...currentMessages,
      {
        role: "user",
        content: trimmedQuestion,
      },
    ]);

    try {
      if (!schemaForPrompt) {
        throw new Error("Cube schema is not available yet. Check the Cube connection status.");
      }

      const generatedQuery = await askGroq(trimmedQuestion);
      const { chartType, ...cubeQuery } = generatedQuery;
      const cubeResponse = await cubeClient.post("/load", { query: cubeQuery });
      const rows = cubeResponse.data?.data || [];
      const normalizedData = normalizeChartData(rows, cubeQuery);

      if (rows.length === 0) {
        setChart(null);
        setMessages((currentMessages) => [
          ...currentMessages,
          {
            role: "assistant",
            content: "Cube returned no rows for that question.",
          },
        ]);
        return;
      }

      setChart({
        title: trimmedQuestion,
        chartType,
        query: cubeQuery,
        data: normalizedData.rows,
        valueKeys: normalizedData.valueKeys,
        isSingleNumber: normalizedData.isSingleNumber,
        singleValue: normalizedData.singleValue,
      });

      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "assistant",
          content: normalizedData.isSingleNumber
            ? "Here’s the number Cube returned."
            : `Here’s the ${chartType} chart Cube returned.`,
        },
      ]);
    } catch (error) {
      const message =
        error.response?.data?.error ||
        error.response?.data?.message ||
        error.message ||
        "Something went wrong while answering that question.";

      setMessages((currentMessages) => [
        ...currentMessages,
        {
          role: "assistant",
          content: message,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    handleQuestion(input);
  }

  return (
    <div className="app-shell">
      <style>{`
        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          background: #f0f4f8;
          color: #1e3a5f;
        }

        button,
        input {
          font: inherit;
        }

        .app-shell {
          display: flex;
          min-height: 100vh;
          background: #f0f4f8;
        }

        .chat-panel {
          display: flex;
          flex-direction: column;
          width: 380px;
          min-width: 320px;
          background: #1e3a5f;
          color: #ffffff;
        }

        .chat-header {
          padding: 24px;
          border-bottom: 1px solid rgba(214, 228, 240, 0.18);
        }

        .app-title {
          margin: 0 0 12px;
          font-size: 22px;
          font-weight: 800;
          letter-spacing: 0;
        }

        .status-row {
          display: flex;
          align-items: center;
          gap: 9px;
          color: #d6e4f0;
          font-size: 14px;
        }

        .status-dot {
          width: 10px;
          height: 10px;
          border-radius: 999px;
          background: #a8c4de;
        }

        .status-dot.connected {
          background: #58d68d;
        }

        .status-dot.error {
          background: #ff7675;
        }

        .messages {
          flex: 1;
          overflow-y: auto;
          padding: 22px 20px;
        }

        .message-row {
          display: flex;
          margin-bottom: 14px;
        }

        .message-row.user {
          justify-content: flex-end;
        }

        .message-bubble {
          max-width: 86%;
          padding: 12px 14px;
          border-radius: 8px;
          line-height: 1.45;
          font-size: 14px;
          overflow-wrap: anywhere;
        }

        .message-row.assistant .message-bubble {
          background: rgba(214, 228, 240, 0.16);
          color: #ffffff;
        }

        .message-row.user .message-bubble {
          background: #2e75b6;
          color: #ffffff;
        }

        .thinking {
          color: #d6e4f0;
          font-size: 14px;
          padding-left: 4px;
        }

        .chat-form {
          display: flex;
          gap: 10px;
          padding: 18px;
          border-top: 1px solid rgba(214, 228, 240, 0.18);
          background: rgba(12, 31, 54, 0.34);
        }

        .chat-input {
          flex: 1;
          min-width: 0;
          border: 1px solid rgba(214, 228, 240, 0.28);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: #ffffff;
          outline: none;
          padding: 12px 13px;
        }

        .chat-input::placeholder {
          color: #a8c4de;
        }

        .send-button,
        .sample-button {
          border: 0;
          border-radius: 8px;
          cursor: pointer;
          transition: transform 160ms ease, background 160ms ease, box-shadow 160ms ease;
        }

        .send-button {
          flex: 0 0 auto;
          background: #2e75b6;
          color: #ffffff;
          font-weight: 700;
          padding: 0 16px;
        }

        .send-button:disabled {
          cursor: not-allowed;
          opacity: 0.58;
        }

        .send-button:not(:disabled):hover,
        .sample-button:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 24px rgba(30, 58, 95, 0.16);
        }

        .chart-panel {
          flex: 1;
          min-width: 0;
          padding: 32px;
          background: #f0f4f8;
        }

        .placeholder {
          display: flex;
          min-height: calc(100vh - 64px);
          align-items: center;
          justify-content: center;
        }

        .placeholder-content {
          width: min(760px, 100%);
        }

        .placeholder-title {
          margin: 0 0 10px;
          color: #1e3a5f;
          font-size: 34px;
          line-height: 1.1;
          letter-spacing: 0;
        }

        .placeholder-copy {
          margin: 0 0 26px;
          color: #496984;
          font-size: 16px;
        }

        .sample-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }

        .sample-button {
          min-height: 72px;
          padding: 18px 20px;
          background: #ffffff;
          color: #1e3a5f;
          border: 1px solid #d6e4f0;
          text-align: left;
          font-weight: 700;
        }

        .chart-card {
          display: flex;
          flex-direction: column;
          height: calc(100vh - 64px);
          min-height: 480px;
          background: #ffffff;
          border: 1px solid #d6e4f0;
          border-radius: 8px;
          box-shadow: 0 18px 42px rgba(30, 58, 95, 0.1);
          overflow: hidden;
        }

        .chart-card-header {
          padding: 22px 24px 12px;
          border-bottom: 1px solid #d6e4f0;
        }

        .chart-title {
          margin: 0;
          color: #1e3a5f;
          font-size: 22px;
          line-height: 1.25;
          letter-spacing: 0;
        }

        .chart-meta {
          margin-top: 7px;
          color: #6c9ab5;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 0;
        }

        .chart-body {
          flex: 1;
          min-height: 0;
          padding: 22px 24px 28px;
        }

        .empty-state,
        .single-number {
          display: flex;
          height: 100%;
          align-items: center;
          justify-content: center;
          color: #496984;
          text-align: center;
        }

        .single-number {
          flex-direction: column;
          gap: 10px;
        }

        .single-number-label {
          color: #6c9ab5;
          font-size: 16px;
        }

        .single-number-value {
          color: #1e3a5f;
          font-size: 58px;
          font-weight: 800;
          letter-spacing: 0;
        }

        @media (max-width: 820px) {
          .app-shell {
            flex-direction: column;
          }

          .chat-panel {
            width: 100%;
            min-height: 48vh;
          }

          .chart-panel {
            padding: 18px;
          }

          .placeholder {
            min-height: 420px;
          }

          .placeholder-title {
            font-size: 28px;
          }

          .sample-grid {
            grid-template-columns: 1fr;
          }

          .chart-card {
            height: 560px;
            min-height: 520px;
          }
        }
      `}</style>

      <aside className="chat-panel">
        <header className="chat-header">
          <h1 className="app-title">AsterBridge Analytics</h1>
          <div className="status-row">
            <span className={`status-dot ${cubeStatus.state}`} />
            <span>{cubeStatus.message}</span>
          </div>
        </header>

        <main className="messages" aria-live="polite">
          {messages.map((message, index) => (
            <div className={`message-row ${message.role}`} key={`${message.role}-${index}`}>
              <div className="message-bubble">{message.content}</div>
            </div>
          ))}
          {isThinking && <div className="thinking">Thinking...</div>}
          <div ref={messagesEndRef} />
        </main>

        <form className="chat-form" onSubmit={handleSubmit}>
          <input
            className="chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask about orders..."
            disabled={isThinking}
          />
          <button className="send-button" type="submit" disabled={isThinking || !input.trim()}>
            Send
          </button>
        </form>
      </aside>

      <section className="chart-panel">
        {!chart ? (
          <div className="placeholder">
            <div className="placeholder-content">
              <h2 className="placeholder-title">Ask AsterBridge orders data a question</h2>
              <p className="placeholder-copy">
                Groq will generate the Cube JSON query from the live schema and render the result here.
              </p>
              <div className="sample-grid">
                {SAMPLE_QUESTIONS.map((question) => (
                  <button
                    className="sample-button"
                    key={question}
                    type="button"
                    onClick={() => handleQuestion(question)}
                    disabled={isThinking}
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <article className="chart-card">
            <header className="chart-card-header">
              <h2 className="chart-title">{chart.title}</h2>
              <div className="chart-meta">{chart.isSingleNumber ? "single value" : chart.chartType}</div>
            </header>
            <div className="chart-body">
              <ChartRenderer chart={chart} />
            </div>
          </article>
        )}
      </section>
    </div>
  );
}

export default App;
