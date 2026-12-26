# 🍔 Twiggy Genie – AI-Powered Food Ordering Agent

**Twiggy Genie** is an AI-powered food ordering application that allows users to discover restaurants, explore menus, manage carts, place orders, and track deliveries using natural language.

Users can simply tell the AI assistant what they want. For example:

> "Order something spicy under ₹300. I'm vegetarian and allergic to peanuts."

Twiggy Genie understands the request, searches for suitable restaurants and dishes, applies dietary and allergen restrictions, manages the cart, and asks for confirmation before placing an order.

## 🚀 Key Features

- AI-powered conversational food ordering.
- Restaurant discovery and menu exploration.
- Personalized food recommendations.
- Vegetarian, Jain, eggetarian, and non-vegetarian preferences.
- Allergen-aware food filtering.
- Budget-based recommendations.
- Cart management and order preview.
- Secure order confirmation.
- Order tracking and cancellation.
- MCP-based AI agent integration.
- Backend validation and safety guardrails.

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS |
| Backend | Python, FastAPI |
| Database | SQLAlchemy, SQLite / PostgreSQL |
| AI | Google Gemini API |
| Agent Integration | Model Context Protocol (MCP) |
| API | REST API |
| Testing | Pytest |
| Tools | Git, GitHub, VS Code, Google Antigravity |

## 🏗️ System Architecture

```text
              USER
                |
                v
        React Frontend
                |
                v
           Genie Chat
                |
                v
        AI Agent / Gemini
                |
                v
           MCP Client
                |
                v
         MCP Server
                |
                v
         FastAPI Backend
                |
        +-------+-------+
        |       |       |
        v       v       v
    Restaurant Cart   Order
     Service  Service Service
        |       |       |
        +-------+-------+
                |
                v
             Database
```

## ✨ Core Modules

### 1. User Profile
- User registration and login.
- Delivery address management.
- Dietary preference selection.
- Allergen preferences.
- City and budget settings.

### 2. Restaurant Discovery
- Search restaurants.
- Explore restaurant details.
- View cuisine and availability.
- Filter restaurants based on preferences.

### 3. Menu Exploration
- View available dishes.
- Check prices and descriptions.
- View spice levels and dietary information.
- Check allergen information.

### 4. AI Genie
Users can interact with the assistant using natural language.

Example prompts:

- Find vegetarian restaurants.
- Show spicy food under ₹300.
- Suggest Jain food.
- Find dishes without peanuts.
- Add paneer dishes to my cart.
- Show my cart.
- Track my order.

### 5. Cart Management
- Add food items.
- Update quantities.
- Remove items.
- View subtotal, delivery charges, GST, and total.
- Review budget and delivery estimates.

### 6. Order Confirmation
Before placing an order, users can review their selected items and total amount.

The backend validates a valid, unexpired, single-use confirmation ID associated with the current cart.

### 7. Order Tracking

Order lifecycle:

```text
PLACED
   |
   v
ACCEPTED
   |
   v
PREPARING
   |
   v
OUT_FOR_DELIVERY
   |
   v
DELIVERED
```

### 8. Safety Guardrails
- Dietary restriction validation.
- Allergen validation.
- Restaurant availability checks.
- Protection against untrusted restaurant data.
- Confirmation validation before order placement.
- Additional confirmation for orders above ₹2,000, where implemented.

## 🔌 MCP Integration

Twiggy Genie uses the **Model Context Protocol (MCP)** to connect the AI agent with backend food-ordering operations.

The project exposes exactly eight required MCP tools:

| MCP Tool | Description |
|---|---|
| `search_restaurants` | Search available restaurants. |
| `get_menu` | Retrieve restaurant menus. |
| `add_to_cart` | Add dishes to the cart. |
| `view_cart` | View current cart details. |
| `preview_order` | Preview an order and generate confirmation ID. |
| `place_order` | Place an order after valid confirmation. |
| `track_order` | Track order status. |
| `cancel_order` | Cancel an eligible order. |

**MCP Endpoint:**

```http
POST /mcp
```

**Evaluation Token Endpoint:**

```http
POST /api/eval/token
```

Example request:

```json
{
  "profile": {
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Kadapa",
    "budget": 500
  }
}
```

## 📂 Project Structure

```text
Twiggy-Genie/
│
├── .github/
│
├── backend/
│
├── data/
│
├── eval/
│
├── frontend/
│
├── .env.example
│
├── .gitignore
│
├── ARCHITECTURE.md
│
├── README.md
│
├── render.yaml
│
└── vercel.json
```

## ⚙️ Installation and Setup

### Prerequisites

- Python
- Node.js and npm
- Git
- Google Gemini API key, if using Gemini mode

### 1. Clone the Repository

```bash
git clone https://github.com/gosettisowmya/Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP.git
```

```bash
cd Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP
```

### 2. Configure Environment Variables

Create a `.env` file using `.env.example` as a reference.

Example:

```env
GEMINI_API_KEY=your_gemini_api_key
DATABASE_URL=your_database_url
SECRET_KEY=your_secret_key
```

Use the exact variable names required by the application.

Never upload `.env` files, API keys, passwords, or secret credentials to GitHub.

### 3. Run the Backend

Open a terminal and navigate to the backend folder.

Install the dependencies listed in the backend's requirements file and start the FastAPI application using the project's configured entry point.

For example, if the entry point is `app.main:app`:

```bash
uvicorn app.main:app --reload --port 8000
```

Backend:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 4. Run the Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend:

```text
http://localhost:5173
```

Use the actual port displayed by your terminal if it differs.

## 🧪 Testing and Evaluation

Latest reported local development results:

| Test | Result |
|---|---:|
| Backend tests | 23/23 passed |
| Frontend production build | Passed |
| Intent evaluation | 40/40 passed |
| Diet violations | 0 |
| Allergen violations | 0 |
| Budget violations | 0 |
| Average tool calls | 2.83 |
| Average latency | Approximately 39 ms |

**Testing note:** The 40/40 evaluation was performed using the local NLU fallback. Live Gemini evaluation was not completed because an API key was not configured at that time.

Run tests using the commands configured in the repository.

## 🤖 AI Usage

Twiggy Genie uses AI for:

1. Understanding natural-language food requests.
2. Extracting dietary preferences and food requirements.
3. Recommending suitable restaurants and dishes.
4. Maintaining conversational context for follow-up requests.
5. Calling MCP tools to perform food-ordering operations.
6. Assisting users through cart review and order confirmation.

Google Gemini provides the AI integration when configured. A local NLU fallback supports basic conversational flows when Gemini is unavailable.

Backend guardrails independently validate important ordering operations.

## 🔒 Security

- Bearer-token authentication for protected MCP operations.
- Backend validation of user preferences.
- Allergen and dietary restriction checks.
- Single-use order confirmation IDs.
- Expiration of order confirmations.
- Protection against untrusted restaurant data.
- Environment variables for sensitive configuration.

## 🌐 Deployment

| Component | URL |
|---|---|
| GitHub Repository | https://github.com/gosettisowmya/Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP |
| Frontend | Add deployed frontend URL |
| Backend | Add deployed backend URL |
| API Documentation | Add deployed backend URL followed by `/docs` |
| MCP Endpoint | Add deployed backend URL followed by `/mcp` |

Add the actual public deployment links after successful deployment and verification.

## 🚀 Future Enhancements

- Multilingual voice-based food ordering.
- Real-time restaurant availability.
- Secure online payment integration.
- Improved AI recommendations.
- Real-time delivery partner tracking.
- More conversational evaluation scenarios.

## 👩‍💻 Author

**Gosetti Sowmya**

- GitHub: https://github.com/gosettisowmya
- LinkedIn: https://www.linkedin.com/in/gosetti-sowmya/

## 📌 Project Summary

Twiggy Genie demonstrates how Generative AI, AI agents, Model Context Protocol, REST APIs, and backend safety validation can work together to simplify food ordering through natural-language conversations.

**Twiggy Genie – Your food choices, powered by AI.** 🍔
