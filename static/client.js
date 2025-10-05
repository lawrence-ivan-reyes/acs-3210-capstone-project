const socket = io();
let users = [];
let editingExpenseId = null;
let lastData = {};

const capitalize = str => str.charAt(0).toUpperCase() + str.slice(1);
const getEl = id => document.getElementById(id);
const userOpts = (sel = '') => users.map(u => `<option value="${u.id}" ${u.id === sel ? 'selected' : ''}>${capitalize(u.name)}</option>`).join('');

getEl('group-name').addEventListener('input', (e) => e.target.value = e.target.value.replace(/[^a-zA-Z0-9]/g, ''));

getEl('join-btn').addEventListener('click', () => {
    const userName = getEl('user-name').value.trim();
    const groupName = getEl('group-name').value.trim();
    const groupPin = getEl('group-pin').value.trim();
    
    if (!userName || !groupName || !groupPin) return alert('Please fill all fields');
    if (groupPin.length !== 4 || !/^\d{4}$/.test(groupPin)) return alert('PIN must be exactly 4 digits');
    
    socket.emit('join-group', { userId: Date.now().toString(), userName, groupId: groupName.toLowerCase(), pin: groupPin });
});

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

getEl('clear-expenses-btn').addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all expenses?')) socket.emit('clear-expenses');
});

function startEdit(exp) {
    editingExpenseId = exp.id;
    const form = exp.isPayment ? 
        `<select id="edit-payer">${userOpts(exp.paidBy)}</select> paid <select id="edit-payee">${userOpts(exp.payee)}</select> $<input type="number" id="edit-amount" value="${exp.amount}" step="0.01" style="width: 80px;">` :
        `<input type="text" id="edit-desc" value="${exp.description}" style="width: 150px;"><input type="number" id="edit-amount" value="${exp.amount}" step="0.01" style="width: 80px;"><select id="edit-paidby">${userOpts(exp.paidBy)}</select>`;
    
    document.querySelector(`[data-expense-id="${exp.id}"]`).innerHTML = `${form}<button onclick="saveEdit('${exp.id}')">Save</button><button onclick="cancelEdit()">Cancel</button>`;
    if (!exp.isPayment) getEl('edit-desc')?.focus();
}

function saveEdit(id) {
    const amount = parseFloat(getEl('edit-amount').value);
    const isPay = getEl('edit-payer');
    const data = isPay ? 
        { expenseId: id, amount, paidBy: isPay.value, payee: getEl('edit-payee').value } :
        { expenseId: id, amount, paidBy: getEl('edit-paidby').value, description: getEl('edit-desc').value.trim() };
    
    if (amount && data.paidBy && (isPay || data.description)) {
        socket.emit('edit-expense', data);
        editingExpenseId = null;
    }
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

socket.on('join-success', (data) => {
    users = data.activeUsers;
    getEl('join-section').hidden = true;
    getEl('app-section').hidden = false;
    getEl('group-display').textContent = getEl('group-name').value;
    render(data);
});

socket.on('join-error', (data) => alert(data.message));

['user-joined', 'expense-added', 'expense-deleted', 'expenses-cleared', 'expense-edited', 'user-left'].forEach(e => {
    socket.on(e, (data) => {
        if (data.activeUsers) users = data.activeUsers;
        lastData = data;
        render(data);
    });
});

function render(data = {}) {
    const { activeUsers = users, balances = {}, expenses = [] } = data;
    
    getEl('active-users').innerHTML = activeUsers.map((u, i) => `<div>${i + 1}. ${capitalize(u.name)}</div>`).join('');
    getEl('paid-by').innerHTML = activeUsers.map(u => `<option value="${u.id}">${capitalize(u.name)}</option>`).join('');
    getEl('split-between').innerHTML = activeUsers.map(u => `<label><input type="checkbox" class="split-checkbox" value="${u.id}" checked>${capitalize(u.name)}</label>`).join('');
    
    const pos = Object.entries(balances).filter(([_, b]) => b > 0);
    const neg = Object.entries(balances).filter(([_, b]) => b < 0);
    const msgs = [];
    
    neg.forEach(([oid, amt]) => {
        const ower = users.find(u => u.id === oid)?.name;
        pos.forEach(([wid]) => {
            const owed = users.find(u => u.id === wid)?.name;
            msgs.push(`${capitalize(ower)} owes ${capitalize(owed)} $${Math.abs(amt).toFixed(2)}`);
        });
    });
    
    Object.entries(balances).forEach(([uid, bal]) => {
        if (bal === 0) msgs.push(`${capitalize(users.find(u => u.id === uid)?.name)} is settled up`);
    });
    
    getEl('balances').innerHTML = msgs.length ? msgs.map(m => `<div class="balance-item">${m}</div>`).join('') : '<div>No balances yet</div>';
    
    getEl('payment-section').innerHTML = neg.length && pos.length ? `
        <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #ccc;">
            <strong>Record Payment:</strong>
            <select id="payer">${neg.map(([id]) => `<option value="${id}">${capitalize(users.find(u => u.id === id)?.name)}</option>`).join('')}</select> paid
            <select id="payee">${pos.map(([id]) => `<option value="${id}">${capitalize(users.find(u => u.id === id)?.name)}</option>`).join('')}</select> $
            <input type="number" id="pay-amt" step="0.01" min="0" style="width: 70px;">
            <button onclick="recordPayment()">Record</button>
        </div>
    ` : '';
    
    if (expenses.length) {
        getEl('expenses').innerHTML = expenses.map(exp => `
            <div class="expense-item" data-expense-id="${exp.id}">
                ${editingExpenseId === exp.id ? '' : `
                    <span>${capitalize(exp.description)}: $${exp.amount.toFixed(2)} (Paid by: ${capitalize(exp.paidByName)})</span>
                    <button onclick='startEdit(${JSON.stringify(exp)})'>Edit</button>
                    <button onclick="socket.emit('delete-expense', {expenseId: '${exp.id}'})">×</button>
                `}
            </div>
        `).join('');
        getEl('total-expenses').innerHTML = `<strong>Total: $${expenses.reduce((s, e) => s + e.amount, 0).toFixed(2)}</strong>`;
    } else {
        getEl('expenses').innerHTML = '<div>No expenses yet</div>';
        getEl('total-expenses').innerHTML = '';
    }
}
