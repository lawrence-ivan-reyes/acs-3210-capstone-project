const express = require('express');
const { Server } = require('socket.io');
const http = require('http');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('static'));

const groupData = { users: [], expenses: [], balances: {} };

function calculateBalances() {
    const balances = {};
    groupData.users.forEach(user => balances[user.id] = 0);
    
    groupData.expenses.forEach(expense => {
        const splitAmount = expense.amount / expense.splitBetween.length;
        expense.splitBetween.forEach(userId => balances[userId] -= splitAmount);
        balances[expense.paidBy] += expense.amount;
    });
    
    groupData.balances = balances;
    return balances;
}

function broadcastUpdate(event, extraData = {}) {
    io.emit(event, {
        activeUsers: groupData.users,
        expenses: groupData.expenses,
        balances: groupData.balances,
        ...extraData
    });
}

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-group', (data) => {
        const user = { id: data.userId, name: data.userName };
        if (!groupData.users.find(u => u.id === user.id)) {
            groupData.users.push(user);
        }
        socket.userId = user.id;
        calculateBalances();
        broadcastUpdate('user-joined', { user });
    });

    socket.on('add-expense', (data) => {
        const expense = {
            id: Date.now().toString(),
            description: data.description,
            amount: parseFloat(data.amount),
            paidBy: data.paidBy,
            paidByName: groupData.users.find(u => u.id === data.paidBy)?.name,
            splitBetween: data.splitBetween
        };
        groupData.expenses.push(expense);
        calculateBalances();
        broadcastUpdate('expense-added', { expense });
    });

    socket.on('delete-expense', (data) => {
        groupData.expenses = groupData.expenses.filter(exp => exp.id !== data.expenseId);
        calculateBalances();
        broadcastUpdate('expense-deleted', { expenseId: data.expenseId });
    });

    socket.on('disconnect', () => {
        const user = groupData.users.find(u => u.id === socket.userId);
        if (user) {
            groupData.users = groupData.users.filter(u => u.id !== socket.userId);
            broadcastUpdate('user-left', { userId: user.id, userName: user.name });
        }
        console.log('User disconnected:', socket.id);
    });
});

server.listen(process.env.PORT || 3000, () => {
    console.log('Divvy running on http://localhost:3000');
});
