const express = require('express');
const { Server } = require('socket.io');
const http = require('http');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('static'));

const groups = {};
const capitalize = str => str.charAt(0).toUpperCase() + str.slice(1);

function getGroup(groupId) {
    if (!groups[groupId]) groups[groupId] = { users: [], expenses: [], balances: {}, pin: null };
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
}

function broadcastUpdate(groupId, event, extraData = {}) {
    const group = getGroup(groupId);
    io.to(groupId).emit(event, { activeUsers: group.users, expenses: group.expenses, balances: group.balances, ...extraData });
}

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-group', (data) => {
        const { userId, userName, groupId, pin } = data;
        const group = getGroup(groupId);
        
        if (!group.pin) group.pin = pin;
        if (group.pin !== pin) return socket.emit('join-error', { message: 'Incorrect PIN! Please try again.' });
        
        socket.join(groupId);
        socket.groupId = groupId;
        socket.userId = userId;
        
        if (!group.users.find(u => u.id === userId)) group.users.push({ id: userId, name: userName });
        
        calculateBalances(groupId);
        
        const payload = { activeUsers: group.users, expenses: group.expenses, balances: group.balances, user: { id: userId, name: userName } };
        socket.emit('join-success', payload);
        socket.to(groupId).emit('user-joined', payload);
    });

    socket.on('add-expense', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        group.expenses.push({
            id: Date.now().toString(),
            description: data.description,
            amount: parseFloat(data.amount),
            paidBy: data.paidBy,
            paidByName: group.users.find(u => u.id === data.paidBy)?.name,
            splitBetween: data.splitBetween
        });
        
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-added');
    });

    socket.on('delete-expense', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        group.expenses = group.expenses.filter(exp => exp.id !== data.expenseId);
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-deleted');
    });

    socket.on('clear-expenses', () => {
        if (!socket.groupId) return;
        
        getGroup(socket.groupId).expenses = [];
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expenses-cleared');
    });

    socket.on('edit-expense', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        const expense = group.expenses.find(exp => exp.id === data.expenseId);
        if (!expense) return;
        
        expense.amount = parseFloat(data.amount);
        expense.paidBy = data.paidBy;
        expense.paidByName = group.users.find(u => u.id === data.paidBy)?.name;
        
        if (expense.isPayment) {
            const payeeName = group.users.find(u => u.id === data.payee)?.name;
            expense.description = `${capitalize(expense.paidByName)} paid ${capitalize(payeeName)}`;
            expense.payee = data.payee;
            expense.splitBetween = [data.payee];
        } else {
            expense.description = data.description;
        }
        
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-edited');
    });

    socket.on('record-payment', (data) => {
        if (!socket.groupId) return;
        
        const group = getGroup(socket.groupId);
        const payerName = group.users.find(u => u.id === data.payer)?.name;
        const payeeName = group.users.find(u => u.id === data.payee)?.name;
        
        group.expenses.push({
            id: Date.now().toString(),
            description: `${capitalize(payerName)} paid ${capitalize(payeeName)}`,
            amount: parseFloat(data.amount),
            paidBy: data.payer,
            paidByName: payerName,
            splitBetween: [data.payee],
            isPayment: true,
            payee: data.payee
        });
        
        calculateBalances(socket.groupId);
        broadcastUpdate(socket.groupId, 'expense-added');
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
