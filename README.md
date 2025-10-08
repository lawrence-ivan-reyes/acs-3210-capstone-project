# Divvy - Real-Time Expense Splitter

A collaborative expense tracking and splitting application that uses WebSockets to provide real-time updates across all connected users.

## App Description
Divvy is a real-time collaborative expense splitting app designed for groups who need to track shared expenses and calculate who owes what. Users can create or join expense groups using a PIN-protected system, add expenses, split costs among group members, record payments, and see balances update instantly across all connected devices.

### Key Features
- PIN-protected group access
- Add and track expenses 
- Real-time user presence tracking
- Automatic balance calculations
- Edit and delete expenses
- Record payments to settle balances
- Live updates across all connected clients

## Justification for Using WebSockets
1. **Real-Time Synchronization**: When one user adds an expense, all other users in the group need to see the update immediately. HTTP polling would create delays and waste resources.

2. **Live User Presence**: The app shows which users are currently active in a group. WebSockets allow instant updates when users join or leave, creating a collaborative experience.

3. **Instant Balance Updates**: When expenses are added, edited, or deleted, balances must be recalculated and displayed to all users immediately. WebSockets ensure everyone sees the same financial data in real-time.

4. **Bi-directional Communication**: The app requires constant two-way communication between server and clients (e.g., user joins → server broadcasts to all → all clients update UI). WebSockets maintain persistent connections ideal for this pattern.

5. **Collaborative Experience**: Multiple users can simultaneously add expenses, record payments, and see changes instantly, creating a truly collaborative expense management experience that wouldn't be possible with traditional HTTP.

## Event Interactions
**Event**: `join-group` (client → server)
- Emits: `{ userId, userName, groupId, pin }`
- Validates PIN and adds user to group

**Event**: `join-success` (server → client) 
- Returns: `{ activeUsers, expenses, balances }`
- Displays main app interface

**Event**: `join-error` (server → client)
- Returns: `{ message }` for incorrect PIN

### WebSocket Events
#### **Event**: `user-joined` (server → all clients in group)
- **Trigger**: New user joins the group
- **Data**: `{ activeUsers, expenses, balances, user }`
- **UI Update**: Updates active users list, recalculates balances

#### **Event**: `add-expense` (client → server)
- **Trigger**: User clicks "Add Expense" button
- **Data**: `{ description, amount, paidBy, splitBetween }`
- **Response**: Broadcasts `expense-added` to all clients

#### **Event**: `expense-added` (server → all clients in group)
- **Trigger**: Server processes new expense
- **Data**: `{ activeUsers, expenses, balances }`
- **UI Update**: Updates expense list and balances

#### **Event**: `delete-expense` (client → server)
- **Trigger**: User clicks delete (×) button
- **Data**: `{ expenseId }`
- **Response**: Broadcasts `expense-deleted` to all clients

#### **Event**: `expense-deleted` (server → all clients in group)
- **Trigger**: Server removes expense
- **Data**: `{ activeUsers, expenses, balances }`
- **UI Update**: Removes expense and recalculates balances

#### **Event**: `edit-expense` (client → server)
- **Trigger**: User saves edited expense
- **Data**: `{ expenseId, amount, paidBy, description }` or `{ expenseId, amount, paidBy, payee }` for payments
- **Response**: Broadcasts `expense-edited` to all clients

#### **Event**: `expense-edited` (server → all clients in group)
- **Trigger**: Server updates expense
- **Data**: `{ activeUsers, expenses, balances }`
- **UI Update**: Updates expense display and recalculates balances

#### **Event**: `record-payment` (client → server)
- **Trigger**: User records a payment to settle balance
- **Data**: `{ payer, payee, amount }`
- **Response**: Creates a payment expense and broadcasts `expense-added`

#### **Event**: `clear-expenses` (client → server)
- **Trigger**: User confirms clearing all expenses
- **Data**: None
- **Response**: Broadcasts `expenses-cleared` to all clients

#### **Event**: `expenses-cleared` (server → all clients in group)
- **Trigger**: Server clears all expenses
- **Data**: `{ activeUsers, expenses, balances }`
- **UI Update**: Clears expense list and resets balances

#### **Event**: `user-left` (server → all clients in group)
- **Trigger**: User disconnects from socket
- **Data**: `{ activeUsers, expenses, balances, userId, userName }`
- **UI Update**: Updates active users list, recalculates balances

## How to Install and Run

### Prerequisites
- Node.js (v14 or higher)
- npm (comes with Node.js)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd capstone-project
```

2. Install dependencies:
```bash
npm install
```

### Running the App

**Development mode** (with auto-reload):
```bash
npm run dev
```

**Production mode**:
```bash
npm start
```

The app will be available at `http://localhost:3000`

### Using the App

1. Open `http://localhost:3000` in your browser
2. Enter your name, a group name (letters/numbers only), and create/enter a 4-digit PIN
3. Share the group name and PIN with others who want to join
4. Start adding expenses, splitting costs, and tracking balances in real-time!

## Project Structure

```
📂 capstone-project
    ├── 📂 static
    │   ├── 📄 client.js      # Client-side WebSocket logic
    │   ├── 📄 index.html     # Main HTML interface
    │   └── 📄 styles.css     # Styling
    ├── 📄 app.js             # Server-side WebSocket logic
    ├── 📄 package.json       # Dependencies
    └── 📄 README.md          # This file
```

## Technologies Used
- **Socket.IO**: WebSocket library for real-time communication
- **Express.js**: Web server framework
- **Vanilla JavaScript**: Client-side logic
- **HTML/CSS**: User interface

## License
MIT

