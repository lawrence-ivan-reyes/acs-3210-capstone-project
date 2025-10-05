const socket = io();
let users = [];
let editingExpenseId = null;
let lastData = {};

const capitalize = str => str.charAt(0).toUpperCase() + str.slice(1);
const getEl = id => document.getElementById(id);

// to prevent non-alphanumeric chars in group name
getEl('group-name').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/[^a-zA-Z0-9]/g, '');
});

// join group
getEl('join-btn').addEventListener('click', () => {
    const userName = getEl('user-name').value.trim();
    const groupName = getEl('group-name').value.trim();
    const groupPin = getEl('group-pin').value.trim();
    
    if (!userName || !groupName || !groupPin) return alert('Please fill all fields');
    if (groupPin.length !== 4 || !/^\d{4}$/.test(groupPin)) return alert('PIN must be exactly 4 digits');
    
    socket.emit('join-group', { userId: Date.now().toString(), userName, groupId: groupName.toLowerCase(), pin: groupPin });
});

// add expense
getEl('add-expense-btn').addEventListener('click', () => {
    const description = getEl('expense-desc').value.trim();
    const amount = parseFloat(getEl('expense-amount').value);
    const paidBy = getEl('paid-by').value;
    const splitBetween = Array.from(document.querySelectorAll('.split-checkbox:checked')).map(cb => cb.value);
    
    if (!description || !amount || !paidBy || splitBetween.length === 0) return alert('Please fill all fields');
    
    socket.emit('add-expense', { description, amount, paidBy, splitBetween });
    getEl('expense-desc').value = '';
    getEl('expense-amount').value = '';
});

// clear all expenses
getEl('clear-expenses-btn').addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all expenses?')) socket.emit('clear-expenses');
});

const userOptions = (selectedId = '') => users.map(u => 
    `<option value="${u.id}" ${u.id === selectedId ? 'selected' : ''}>${capitalize(u.name)}</option>`
).join('');

// edit expense
function startEdit(exp) {
    editingExpenseId = exp.id;
    const editForm = exp.isPayment ? `
        <select id="edit-payer">${userOptions(exp.paidBy)}</select> paid
        <select id="edit-payee">${userOptions(exp.payee)}</select> $
        <input type="number" id="edit-amount" value="${exp.amount}" step="0.01" style="width: 80px;">
    ` : `
        <input type="text" id="edit-desc" value="${exp.description}" style="width: 150px;">
        <input type="number" id="edit-amount" value="${exp.amount}" step="0.01" style="width: 80px;">
        <label>Paid by:</label>
        <select id="edit-paidby">${userOptions(exp.paidBy)}</select>
    `;
    
    document.querySelector(`[data-expense-id="${exp.id}"]`).innerHTML = `
        ${editForm}
        <button onclick="saveEdit('${exp.id}')">Save</button>
        <button onclick="cancelEdit()">Cancel</button>
    `;
    if (!exp.isPayment) getEl('edit-desc')?.focus();
}

function saveEdit(expenseId) {
    const amount = parseFloat(getEl('edit-amount').value);
    const isPayer = getEl('edit-payer');
    
    const data = isPayer ? {
        expenseId, amount, paidBy: isPayer.value, payee: getEl('edit-payee').value
    } : {
        expenseId, amount, paidBy: getEl('edit-paidby').value, description: getEl('edit-desc').value.trim()
    };
    
    if (amount && data.paidBy && (isPayer || data.description)) {
        socket.emit('edit-expense', data);
    }
    editingExpenseId = null;
}

function cancelEdit() {
    editingExpenseId = null;
    render(lastData);
}

function recordPayment() {
    const amount = parseFloat(getEl('pay-amt').value);
    if (!amount || amount <= 0) return alert('Enter amount');
    
    socket.emit('record-payment', { payer: getEl('payer').value, payee: getEl('payee').value, amount });
    getEl('pay-amt').value = '';
}

// handle successful join
socket.on('join-success', (data) => {
    users = data.activeUsers;
    getEl('join-section').hidden = true;
    getEl('app-section').hidden = false;
    getEl('group-display').textContent = getEl('group-name').value;
    render(data);
});

// handle wrong PIN
socket.on('join-error', (data) => alert(data.message));

// all socket events just render
['user-joined', 'expense-added', 'expense-deleted', 'expenses-cleared', 'expense-edited', 'user-left'].forEach(event => {
    socket.on(event, (data) => {
        if (data.activeUsers) users = data.activeUsers;
        lastData = data;
        render(data);
    });
});

// to render UI
function render(data = {}) {
    const { activeUsers = users, balances = {}, expenses = [] } = data;
    
    // active users
    getEl('active-users').innerHTML = activeUsers.map((u, i) => `<div>${i + 1}. ${capitalize(u.name)}</div>`).join('');
    
    // 'paid by' dropdown  
    getEl('paid-by').innerHTML = activeUsers.map(u => `<option value="${u.id}">${capitalize(u.name)}</option>`).join('');
    
    // split checkboxes
    getEl('split-between').innerHTML = activeUsers.map(u => `
        <label>
            <input type="checkbox" class="split-checkbox" value="${u.id}" checked>
            ${capitalize(u.name)}
        </label>
    `).join('');
    
    // balances
    const positive = Object.entries(balances).filter(([_, bal]) => bal > 0);
    const negative = Object.entries(balances).filter(([_, bal]) => bal < 0);
    const messages = [];
    
    negative.forEach(([owerId, owesAmount]) => {
        const ower = users.find(u => u.id === owerId);
        positive.forEach(([owedId]) => {
            const owed = users.find(u => u.id === owedId);
            messages.push(`${capitalize(ower?.name)} owes ${capitalize(owed?.name)} $${Math.abs(owesAmount).toFixed(2)}`);
        });
    });
    
    Object.entries(balances).forEach(([userId, balance]) => {
        if (balance === 0) messages.push(`${capitalize(users.find(u => u.id === userId)?.name)} is settled up`);
    });
    
    getEl('balances').innerHTML = messages.length > 0
        ? messages.map(msg => `<div class="balance-item">${msg}</div>`).join('')
        : '<div>No balances yet</div>';
    
    // payment section
    const opts = arr => arr.map(([id]) => `<option value="${id}">${capitalize(users.find(u => u.id === id)?.name)}</option>`).join('');
    getEl('payment-section').innerHTML = negative.length > 0 && positive.length > 0 ? `
        <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #ccc;">
            <strong>Record Payment:</strong>
            <select id="payer">${opts(negative)}</select> paid
            <select id="payee">${opts(positive)}</select> $
            <input type="number" id="pay-amt" step="0.01" min="0" style="width: 70px;">
            <button onclick="recordPayment()">Record</button>
        </div>
    ` : '';
    
    // expenses
    if (expenses.length > 0) {
        getEl('expenses').innerHTML = expenses.map(exp => `
            <div class="expense-item" data-expense-id="${exp.id}">
                ${editingExpenseId === exp.id ? '' : `
                    <span>${capitalize(exp.description)}: $${exp.amount.toFixed(2)} (Paid by: ${capitalize(exp.paidByName)})</span>
                    <button onclick='startEdit(${JSON.stringify(exp)})'>Edit</button>
                    <button onclick="socket.emit('delete-expense', {expenseId: '${exp.id}'})">×</button>
                `}
            </div>
        `).join('');
        
        const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
        getEl('total-expenses').innerHTML = `<strong>Total: $${total.toFixed(2)}</strong>`;
    } else {
        getEl('expenses').innerHTML = '<div>No expenses yet</div>';
        getEl('total-expenses').innerHTML = '';
    }
}
