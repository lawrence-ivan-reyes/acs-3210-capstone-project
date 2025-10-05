const express = require('express');
const { Server } = require('socket.io');
const http = require('http');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('static'));

const groups = {};

function getGroup(groupId) {
    if (!groups[groupId]) groups[groupId] = { users: [], expenses: [], balances: {}, pin: null };
    return groups[groupId];
}

function updateAndBroadcast(groupId, event, extraData = {}) {
    const group = getGroup(groupId);
    const balances = {};
    
    group.users.forEach(user => balances[user.id] = 0);
    group.expenses.forEach(exp => {
        const split = exp.amount / exp.splitBetween.length;
        exp.splitBetween.forEach(id => balances[id] -= split);
        balances[exp.paidBy] += exp.amount;
    });
    
    group.balances = balances;
    io.to(groupId).emit(event, { activeUsers: group.users, expenses: group.expenses, balances, ...extraData });
}

io.on('connection', (socket) => {
    socket.on('join-group', (data) => {
        const { userId, userName, groupId, pin } = data;
        const group = getGroup(groupId);
        
        if (!group.pin) group.pin = pin;
        if (group.pin !== pin) return socket.emit('join-error', { message: 'Incorrect PIN! Please try again.' });
        
        socket.join(groupId);
        socket.groupId = groupId;
        socket.userId = userId;
        
        if (!group.users.find(u => u.id === userId)) group.users.push({ id: userId, name: userName });
        
        updateAndBroadcast(groupId, 'user-joined', { user: { id: userId, name: userName } });
        socket.emit('join-success', { activeUsers: group.users, expenses: group.expenses, balances: group.balances });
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
        updateAndBroadcast(socket.groupId, 'expense-added');
    });

    socket.on('delete-expense', (data) => {
        if (!socket.groupId) return;
        getGroup(socket.groupId).expenses = getGroup(socket.groupId).expenses.filter(e => e.id !== data.expenseId);
        updateAndBroadcast(socket.groupId, 'expense-deleted');
    });

    socket.on('clear-expenses', () => {
        if (!socket.groupId) return;
        getGroup(socket.groupId).expenses = [];
        updateAndBroadcast(socket.groupId, 'expenses-cleared');
    });

    socket.on('edit-expense', (data) => {
        if (!socket.groupId) return;
        const group = getGroup(socket.groupId);
        const exp = group.expenses.find(e => e.id === data.expenseId);
        if (!exp) return;
        
        exp.amount = parseFloat(data.amount);
        exp.paidBy = data.paidBy;
        exp.paidByName = group.users.find(u => u.id === data.paidBy)?.name;
        
        if (exp.isPayment) {
            exp.description = `${exp.paidByName} paid ${group.users.find(u => u.id === data.payee)?.name}`;
            exp.payee = data.payee;
            exp.splitBetween = [data.payee];
        } else {
            exp.description = data.description;
        }
        updateAndBroadcast(socket.groupId, 'expense-edited');
    });

    socket.on('record-payment', (data) => {
        if (!socket.groupId) return;
        const group = getGroup(socket.groupId);
        const payerName = group.users.find(u => u.id === data.payer)?.name;
        const payeeName = group.users.find(u => u.id === data.payee)?.name;
        
        group.expenses.push({
            id: Date.now().toString(),
            description: `${payerName} paid ${payeeName}`,
            amount: parseFloat(data.amount),
            paidBy: data.payer,
            paidByName: payerName,
            splitBetween: [data.payee],
            isPayment: true,
            payee: data.payee
        });
        updateAndBroadcast(socket.groupId, 'expense-added');
    });

    socket.on('disconnect', () => {
        if (!socket.groupId) return;
        const group = getGroup(socket.groupId);
        const user = group.users.find(u => u.id === socket.userId);
        
        if (user) {
            group.users = group.users.filter(u => u.id !== socket.userId);
            updateAndBroadcast(socket.groupId, 'user-left', { userId: user.id, userName: user.name });
        }
    });
});

server.listen(process.env.PORT || 3000, () => {
    console.log('Divvy running on http://localhost:3000');
});
