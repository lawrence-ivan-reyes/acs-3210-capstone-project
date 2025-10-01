const express = require('express');
const { Server } = require('socket.io');
const http = require('http');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('static'));

const groups = {};

function getGroup(groupId) {
    if (!groups[groupId]) {
        groups[groupId] = { users: [], expenses: [], balances: {} };
    }
    return groups[groupId];
}

function calculateBalances(groupId) {
    const group = getGroup(groupId);
    const balances = {};
    group.users.forEach(user => balances[user.id] = 0);
    
    group.expenses.forEach(expense => {
        const splitAmount = expense.amount / expense.splitBetween.length;
        expense.splitBetween.forEach(userId => balances[userId] -= splitAmount);
        balances[expense.paidBy] += expense.amount;
    });
    
    group.balances = balances;
    return balances;
}

function broadcastUpdate(groupId, event, extraData = {}) {
    const group = getGroup(groupId);
    io.to(groupId).emit(event, {
        activeUsers: group.users,
        expenses: group.expenses,
        balances: group.balances,
        ...extraData
    });
}

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-group', (data) => {
        const { userId, userName, groupId } = data;
        const group = getGroup(groupId);
        
        socket.join(groupId);
        socket.groupId = groupId;
        socket.userId = userId;
        
        if (!group.users.find(u => u.id === userId)) {
            group.users.push({ id: userId, name: userName });
        }
        
        calculateBalances(groupId);
        broadcastUpdate(groupId, 'user-joined', { user: { id: userId, name: userName } });
    });

    socket.on('add-expense', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        const expense = {
            id: Date.now().toString(),
            description: data.description,
            amount: parseFloat(data.amount),
            paidBy: data.paidBy,
            paidByName: group.users.find(u => u.id === data.paidBy)?.name,
            splitBetween: data.splitBetween
        };
        
        group.expenses.push(expense);
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-added', { expense });
    });

    socket.on('delete-expense', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        group.expenses = group.expenses.filter(exp => exp.id !== data.expenseId);
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-deleted', { expenseId: data.expenseId });
    });

    socket.on('disconnect', () => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        const user = group.users.find(u => u.id === socket.userId);
        
        if (user) {
            group.users = group.users.filter(u => u.id !== socket.userId);
            broadcastUpdate(socket.groupId, 'user-left', { userId: user.id, userName: user.name });
        }
        
        console.log('User disconnected:', socket.id);
    });
});

server.listen(process.env.PORT || 3000, () => {
    console.log('Divvy running on http://localhost:3000');
});
