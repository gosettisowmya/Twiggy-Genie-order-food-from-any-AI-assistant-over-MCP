🍔 Twiggy Genie --- AI-Powered Food Ordering Agent
Twiggy Genie is an AI-powered food ordering application that helps
users discover restaurants, explore menus, manage carts, place orders,
and track deliveries using natural language.

For example, a user can ask:
"Order something spicy under ₹300 that arrives in 30 minutes. I'm
vegetarian and allergic to peanuts."

Twiggy Genie interprets the request, checks restaurant and menu
information, applies dietary and allergen restrictions, recommends
suitable dishes, and guides the user through cart review and order
confirmation.

The project combines Generative AI, Model Context Protocol (MCP), a
commerce backend, and a conversational web interface.
🚀 Key Features
- Natural-language food ordering through an AI assistant.
- Restaurant discovery and menu exploration.
- Personalized recommendations based on dietary preferences.
- Vegetarian, Jain, eggetarian, and non-vegetarian profiles.
- Allergen-aware food filtering.
- Budget- and delivery-time-based recommendations.
- Cart management and order preview.
- Explicit user confirmation before placing an order.
- Order tracking and cancellation workflows.
- MCP-based integration between the AI agent and commerce backend.
- Backend validation for important ordering constraints.
🎯 Problem Statement
Traditional food-ordering applications require users to search
restaurants, apply filters, inspect menus, compare prices, and manage
their carts manually. This can be inconvenient when users have several
requirements, such as dietary preferences, allergies, budget limits,
spice preferences, and delivery-time constraints.

Twiggy Genie addresses this through a conversational AI agent that
understands user intent and uses controlled backend tools to carry out
food-ordering operations.
💡 How It Works
1. The user describes their food requirements in natural language.
2. The Genie identifies relevant preferences and constraints.
3. The application searches for suitable restaurants.
4. The Genie retrieves menus and recommends suitable dishes.
5. The user selects dishes and adds them to the cart.
6. The application displays the cart and order preview.
7. The user explicitly confirms the order.
8. The backend validates the confirmation and places the order.
9. The user can track the order status.
The backend independently validates important constraints. An AI
recommendation alone does not authorize an order.
🛠️ Technology Stack
  Layer               Technologies
  Frontend            React, TypeScript, Tailwind CSS
Backend             Python, FastAPI
Database            SQLAlchemy, PostgreSQL / SQLite
AI integration      Google Gemini API
Agent integration   Model Context Protocol (MCP)
MCP transport       Streamable HTTP
API communication   REST APIs
Testing             Pytest, frontend build checks
Development tools   Git, GitHub, VS Code, Google Antigravity
Verify this table against the actual implementation before submission.
Remove or replace technologies that are not used in the repository.

🏗️ System Architecture
                    USER
                      |
                      v
            React Web Application
                      |
                      v
                 Genie Chat UI
                      |
                      v
              AI Agent / Gemini
                      |
                      v
                  MCP Client
                      |
                      v
              Remote MCP Server
                      |
                      v
               FastAPI Backend
                      |
             +--------+--------+
             |        |        |
             v        v        v
         Restaurant  Cart     Order
          Service   Service  Service
             |        |        |
             +--------+--------+
                      |
                      v
                   Database
The MCP server exposes controlled tools for the AI agent. The backend
remains responsible for authentication, validation, cart operations,
order confirmation, and order lifecycle operations.
✨ Main Application Modules
1. User Authentication and Profile
Users can register, log in, and manage food preferences. Profile
information can include:
- Delivery address.
- Dietary preference.
- Food allergens.
- City.
- Maximum food budget.
Supported dietary preferences include vegetarian, Jain, eggetarian, and
non-vegetarian.
2. Restaurant Discovery
- Search restaurants.
- View restaurant details and cuisine information.
- Check restaurant availability.
- View delivery-time information.
- Filter restaurants according to supported preferences.
3. Menu Exploration
Users can inspect dish details such as name, description, price, food
category, spice level, dietary information, allergen information, and
image.
4. AI-Powered Genie
Example requests:
- "Find vegetarian restaurants."
- "Show me spicy food under ₹300."
- "Suggest Jain food without onion and garlic."
- "Find food without peanuts."
- "Add two paneer dishes to my cart."
- "Show my cart."
- "Track my latest order."
The assistant can use conversational context for follow-up requests,
subject to the capabilities of the configured AI or fallback
implementation.
5. Cart Management
The cart supports adding, updating, removing, and viewing food items. It
can display:
- Dish details and quantities.
- Item subtotal.
- Delivery fee.
- GST.
- Total amount.
- Estimated delivery time.
- Budget warnings.
A cart change should invalidate an earlier order preview so that an old
confirmation cannot be applied to a changed cart.
6. Order Preview and Confirmation
Before an order is placed, the user reviews the restaurant, items,
quantities, total amount, delivery details, and estimated delivery time.

The backend requires a valid, unexpired, single-use confirmation ID
associated with the user's current cart before accepting an order.
7. Order Tracking
The supported order lifecycle is:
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
The application provides order status and delivery information according
to the implemented tracking functionality.
8. Safety and Backend Guardrails
The project is designed to enforce important ordering constraints in the
backend rather than relying only on AI-generated responses.

Examples include:
- Validate dietary restrictions.
- Check allergen restrictions.
- Treat restaurant and menu content as untrusted data.
- Do not allow prompt-injection instructions in restaurant data to
  override application rules.
- Require additional confirmation for orders above ₹2,000.
- Reject invalid or expired confirmation IDs.
- Prevent reuse of confirmation IDs.
- Prevent ordering from closed restaurants.
Confirm each guardrail is implemented and tested before describing it as
production-ready.
🔌 MCP Integration
Twiggy Genie uses the Model Context Protocol (MCP) to connect the AI
agent with the food-ordering backend.

The required MCP server exposes exactly these eight tool names:
  Tool                                Purpose
  search_restaurants                Search restaurants based on user
requirements.

  get_menu                          Retrieve the menu of a selected
restaurant.

  add_to_cart                       Add selected food items to the
user's cart.

  view_cart                         Retrieve the current cart details.

  preview_order                     Generate an order preview and
confirmation ID.

  place_order                       Place an order after valid user
confirmation.

  track_order                       Retrieve order status and tracking
information.
cancel_order                      Cancel an eligible order.
MCP Endpoint
POST /mcp
The MCP endpoint uses bearer-token authentication.
Evaluation Token Endpoint
POST /api/eval/token
Content-Type: application/json
Example request:
{
  "profile": {
    "diet": "veg",
    "allergens": ["peanuts"],
    "city": "Kadapa",
    "budget": 500
  }
}
Example response:
{
  "token": "YOUR_GENERATED_TOKEN"
}
Use the returned token as a bearer token when accessing protected MCP
functionality. The example token above is a placeholder, not a real
credential.
🔐 Order Confirmation Workflow
User selects food
       |
       v
   Add to cart
       |
       v
   View cart
       |
       v
  Preview order
       |
       v
Generate confirmation ID
       |
       v
Ask user for confirmation
       |
       v
User confirms explicitly
       |
       v
Validate confirmation ID
       |
       v
   Place order
       |
       v
  Order created
The backend should verify that the confirmation ID exists, has not
expired, has not been used, belongs to the user's current cart, and
matches the order being submitted.
📂 Project Structure
The following is a representative structure. Keep it synchronized with
the actual repository:
twiggy-genie/
│
├── .github/
├── backend/
├── data/
├── eval/
├── frontend/
├── .env.example
├── .gitignore
├── ARCHITECTURE.md
├── README.md
├── render.yaml
└── vercel.json
⚙️ Installation and Setup
Prerequisites
- Python version supported by the backend dependencies.
- Node.js and npm.
- Git.
- A Google Gemini API key if Gemini mode is enabled.
- PostgreSQL only if the configured database uses PostgreSQL.
1. Clone the Repository
git clone https://github.com/gosettisowmya/Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP.git
cd Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP
2. Configure Environment Variables
Copy .env.example to .env and fill in the values required by the
application.

Example variables (use the exact names expected by your code):
APP_ENV=development
DEBUG=true

DATABASE_URL=sqlite:///./twiggy_genie.db

GEMINI_API_KEY=your_gemini_api_key
SECRET_KEY=replace_with_a_secure_random_secret

FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://127.0.0.1:8000
Security notes:
- Never commit .env files.
- Never publish API keys, passwords, secret keys, or user tokens.
- Keep .env.example limited to variable names and safe placeholder
  values.
- Configure production secrets through your hosting provider's
  environment-variable settings.
- Confirm the actual variable names in the backend and frontend before
  running the application.
3. Backend Setup
The exact backend commands depend on the repository's dependency-file
location. If requirements.txt is inside backend/, run:
cd backend
python -m venv venv
Activate the environment on Windows:
venv\Scripts\Activate.ps1
Install dependencies:
pip install -r requirements.txt
Start the backend (adjust the import path if the application entry point
differs):
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
Backend URL:
http://127.0.0.1:8000
API documentation, if enabled:
http://127.0.0.1:8000/docs
4. Frontend Setup
Open a second terminal and run:
cd frontend
npm install
npm run dev
The Vite development server commonly runs at:
http://localhost:5173
Use the URL printed by the terminal if a different port is selected.
5. Load the Challenge Dataset
The challenge dataset contains:
- 120 restaurants.
- 3,000 dishes.
- 40 sample intents.
Dataset download:

Download the challenge
dataset

Place and import the dataset according to the import script and paths
used by the repository. Do not assume that simply extracting the ZIP
automatically loads the data into the database.
🧪 Testing and Evaluation
Latest Reported Local Results
The latest development report recorded the following results:

  Test category                                   Reported result
  Backend automated tests                            23/23 passed
Frontend production build                                Passed
Intent evaluation                                  40/40 passed
Diet violations                                               0
Allergen violations                                           0
Budget violations                                             0
Average tool calls                                         2.83
Average latency                             Approximately 39 ms
External AI cost in fallback evaluation                  $0.00

Important evaluation limitation: The 40/40 intent evaluation was run
using the local NLU fallback. Gemini mode was not tested at that time
because a Gemini API key was not configured. These results must not be
represented as a successful live Gemini evaluation.

Run the tests using the commands and scripts actually present in the
repository. For example:
pytest -q
For the frontend production build:
cd frontend
npm run build
Update this section with fresh results after testing the final version.
Evaluation Scenarios
The evaluation suite is intended to cover:
- Vegetarian, Jain, eggetarian, and non-vegetarian requests.
- Allergen restrictions.
- Budget restrictions.
- Spice preferences.
- Delivery-time requirements.
- Restaurant availability.
- Cart updates.
- Order preview.
- Confirmation validation.
- Order placement.
- Order tracking.
- Cancellation.
- Follow-up conversation requests.
👤 Reviewer Access and Test Login
Provide reviewer access only after creating a dedicated test account.

  Field               Value
  Application URL     ADD_DEPLOYED_FRONTEND_URL
Test email          ADD_TEST_EMAIL
Test password       ADD_TEST_PASSWORD
Backend URL         ADD_DEPLOYED_BACKEND_URL
API documentation   ADD_DEPLOYED_BACKEND_URL/docs
MCP endpoint        ADD_DEPLOYED_BACKEND_URL/mcp

If reviewers can register their own accounts, replace the test
credentials with clear registration instructions.

Do not publish personal account credentials or production secrets.
🌐 Live Deployment
Fill in and verify these links after deployment:
  Component                           URL
  Frontend                            ADD_FRONTEND_LIVE_URL

  Backend                             ADD_BACKEND_LIVE_URL

  API documentation                   ADD_BACKEND_LIVE_URL/docs

  Remote MCP server                   ADD_BACKEND_LIVE_URL/mcp
GitHub repository                   Twiggy Genie on
GitHub
Do not mark deployment as complete until the links have been tested from
an incognito browser and the remote MCP endpoint has been verified.
📊 Feature Status
Update this table to reflect the actual state of the submitted build.
  Feature                             Reported status
  User authentication and profile     Implemented locally

  Restaurant discovery                Implemented locally

  Menu exploration                    Implemented locally

  Dietary filtering                   Implemented locally

  Allergen filtering                  Implemented locally

  AI Genie chat                       Fallback available; live Gemini
testing pending

  MCP server                          Local implementation available;
remote verification pending

  Cart management                     Implemented locally

  Order preview                       Implemented locally

  Confirmation validation             Implemented locally

  Order placement                     Implemented locally

  Order tracking                      Implemented locally

  Order cancellation                  Implemented locally

  Backend automated tests             23/23 passed in reported run

  Intent evaluation                   40/40 passed in fallback mode
Public deployment                   Pending verification
A local implementation is not the same as a production-verified feature.
Update these statuses after final deployment and testing.
🤖 AI Usage Log
Twiggy Genie uses AI to make food ordering conversational.
AI capabilities
1. Natural-language understanding: Interprets food requests and
   extracts preferences such as cuisine, budget, dietary restrictions,
   allergens, and spice level.
2. Conversational context: Supports follow-up requests such as
   "make it less spicy" or "replace that dish with paneer", where
   supported by the configured agent.
3. Food recommendations: Suggests dishes based on user requirements
   and available menu information.
4. Tool calling: Uses MCP tools to search restaurants, retrieve
   menus, manage carts, preview orders, and track orders.
5. Order assistance: Guides users through order review and explicit
   confirmation.
AI integration and fallback
- Google Gemini API provides the configured AI conversational
  experience when a valid API key is supplied.
- MCP connects the AI agent to backend commerce operations.
- A local NLU fallback supports basic conversational flows when Gemini
  is unavailable or not configured.
- Backend guardrails validate important ordering constraints
  independently of AI-generated responses.
Human confirmation
The AI agent must not independently finalize an order. Users review the
order preview and explicitly confirm before the backend places the
order.
Testing transparency
The reported local fallback evaluation achieved 40/40 test cases. Live
Gemini evaluation must be reported separately after testing with a valid
API key. Do not claim that fallback results were generated by Gemini.
🔒 Security Considerations
- Store API credentials in environment variables.
- Require authentication for user-specific operations.
- Protect MCP access with bearer-token authentication.
- Validate dietary and allergen restrictions in the backend.
- Treat restaurant and menu content as untrusted data.
- Use time-limited, single-use order confirmation IDs.
- Invalidate old previews when the cart changes.
- Require additional confirmation for orders above ₹2,000, if
  implemented in the final build.
- Exclude secrets and local environment files from Git.
Before submission, inspect both the current repository and Git history
for accidentally committed credentials. Removing a secret from the
latest commit does not remove it from earlier Git history; rotate any
exposed credential.
⚖️ Design Decisions and Trade-offs
AI and backend responsibilities
The AI agent handles natural-language interaction and recommendations.
The backend handles authorization, data validation, and order execution.
This separation avoids relying only on AI-generated responses for
important operations.
MCP-based integration
MCP provides a standardized interface for the AI agent to interact with
backend tools. The model uses a fixed set of controlled tools rather
than directly manipulating the database.
Explicit order confirmation
Requiring a valid confirmation ID and explicit user approval adds a step
to checkout, but helps prevent accidental or unauthorized purchases.
Local NLU fallback
A local fallback allows basic conversational flows to work when the
external Gemini API is unavailable. However, fallback behavior is not
equivalent to a fully functioning Gemini-powered experience.
🚀 Future Improvements
- Improve recommendations using user feedback.
- Integrate live restaurant availability.
- Add secure payment processing.
- Improve delivery tracking with real delivery-partner data.
- Add multilingual voice-based ordering.
- Expand conversational evaluation datasets.
- Improve recommendation explainability.
- Add restaurant and customer analytics.
👩‍💻 Project
Twiggy Genie --- AI Food Ordering Agent

This project demonstrates the integration of:
- Generative AI and AI agents.
- Model Context Protocol.
- REST API development.
- Backend business logic.
- Database management.
- Conversational user interfaces.
- Safety and validation guardrails.
