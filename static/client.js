const socket = io();
let users = [];

function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// to prevent non-alphanumeric chars in group name
document.getElementById('group-name').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/[^a-zA-Z0-9]/g, '');
});

// join group
document.getElementById('join-btn').addEventListener('click', () => {
    const userName = document.getElementById('user-name').value.trim();
    const groupName = document.getElementById('group-name').value.trim();
    
    if (!userName || !groupName) {
        return alert('Please enter both name and group name');
    }
    
    socket.emit('join-group', {
        userId: Date.now().toString(),
        userName: userName,
        groupId: groupName.toLowerCase()
    });
    
    document.getElementById('join-section').hidden = true;
    document.getElementById('app-section').hidden = false;
});

// add expense
document.getElementById('add-expense-btn').addEventListener('click', () => {
    const description = document.getElementById('expense-desc').value.trim();
    const amount = parseFloat(document.getElementById('expense-amount').value);
    const paidBy = document.getElementById('paid-by').value;
    const splitBetween = Array.from(document.querySelectorAll('.split-checkbox:checked'))
        .map(cb => cb.value);
    
    if (!description || !amount || !paidBy || splitBetween.length === 0) {
        return alert('Please fill all fields');
    }
    
    socket.emit('add-expense', { description, amount, paidBy, splitBetween });
    document.getElementById('expense-desc').value = '';
    document.getElementById('expense-amount').value = '';
});

// socket events
socket.on('user-joined', (data) => {
    users = data.activeUsers;
    render(data);
});

socket.on('expense-added', (data) => {
    render(data);
});

socket.on('expense-deleted', (data) => {
    render(data);
});

socket.on('user-left', (data) => {
    users = data.activeUsers;
    render(data);
});

// to render UI
function render(data) {
    const { activeUsers = users, balances = {}, expenses = [] } = data;
    
    // active users
    document.getElementById('active-users').innerHTML = 
        activeUsers.map((u, i) => `<div>${i + 1}. ${capitalize(u.name)}</div>`).join('');
    
    // 'paid by' dropdown
    document.getElementById('paid-by').innerHTML = 
        activeUsers.map(u => `<option value="${u.id}">${capitalize(u.name)}</option>`).join('');
    
    // split checkboxes
    document.getElementById('split-between').innerHTML = 
        activeUsers.map(u => `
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
        if (balance === 0) {
            const user = users.find(u => u.id === userId);
            messages.push(`${capitalize(user?.name)} is settled up`);
        }
    });
    
    document.getElementById('balances').innerHTML = messages.length > 0
        ? messages.map(msg => `<div class="balance-item">${msg}</div>`).join('')
        : '<div>No balances yet</div>';
    
    // expenses
    if (expenses.length > 0) {
        document.getElementById('expenses').innerHTML = 
            expenses.map(exp => `
                <div class="expense-item">
                    <span>${capitalize(exp.description)}: $${exp.amount.toFixed(2)} (Paid for by: ${capitalize(exp.paidByName)})</span>
                    <button onclick="socket.emit('delete-expense', {expenseId: '${exp.id}'})">×</button>
                </div>
            `).join('');
        
        const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
        document.getElementById('total-expenses').innerHTML = 
            `<strong>Total: $${total.toFixed(2)}</strong>`;
    } else {
        document.getElementById('expenses').innerHTML = '<div>No expenses yet</div>';
        document.getElementById('total-expenses').innerHTML = '';
    }
}
