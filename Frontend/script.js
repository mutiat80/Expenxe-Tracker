
// ==========================================
// 1. API CONNECTION
// ==========================================

//const API_URL = "http://127.0.0.1:5000";

const API_URL = "http://localhost:5000";

// ==========================================
// CUSTOM NOTIFICATION FUNCTION
// ==========================================

function showCustomAlert(message, type = "success") {

    const alertBox = document.getElementById("custom-alert");
    const alertIcon = document.getElementById("alert-icon");
    const alertMessage = document.getElementById("alert-message");

    if (!alertBox || !alertIcon || !alertMessage) return;

    alertMessage.textContent = message;

    if (type === "success") {
        alertIcon.textContent = "✅";
        alertBox.style.background = "linear-gradient(135deg, #11998e, #38ef7d)";
    } 
    else if (type === "error") {
        alertIcon.textContent = "❌";
        alertBox.style.background = "linear-gradient(135deg, #cb2d3e, #ef473a)";
    } 
    else {
        alertIcon.textContent = "⚠️";
        alertBox.style.background = "linear-gradient(135deg, #f7971e, #ffd200)";
    }

    alertBox.style.display = "flex";

    setTimeout(() => {
        alertBox.style.display = "none";
    }, 3500);
}


// ==========================================
// 2. CURRENCY SETTINGS
// ==========================================

const currencySelector = document.getElementById("currency");
const amountLabel = document.querySelector('label[for="amount"]');

let selectedCurrency = currencySelector
    ? currencySelector.value
    : "NGN";

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: selectedCurrency
    }).format(Number(amount) || 0);
}


// ==========================================
// 3. HTML ELEMENTS
// ==========================================

// Expense form
const expenseForm = document.getElementById("expense-form");
const expensesList = document.getElementById("expenses-list");
const successMessage = document.getElementById("success-message");

// Dashboard
const totalExpenses = document.getElementById("total-expenses");
const expenseCount = document.getElementById("expense-count");

// General spending analytics
const analyticsTotal = document.getElementById("analytics-total");
const analyticsAverage = document.getElementById("analytics-average");
const categoryTotals = document.getElementById("category-totals");

// Category filter
const categoryFilter = document.getElementById("category-filter");

// Monthly analytics
const analyticsMonth = document.getElementById("analytics-month");
const monthlyTotal = document.getElementById("monthly-total");
const monthlyCount = document.getElementById("monthly-count");
const monthlyAverage = document.getElementById("monthly-average");
const monthlyCategoryTotals =
    document.getElementById("monthly-category-totals");

// Chart canvases
const dailySpendingChart =
    document.getElementById("daily-spending-chart");

const monthlyCategoryChartCanvas =
    document.getElementById("monthly-category-chart");

const yearlySpendingChartCanvas =
    document.getElementById("yearly-spending-chart");


// ==========================================
// 4. CHART VARIABLES AND EXPENSE STORAGE
// ==========================================

let dailyChartInstance = null;
let categoryChartInstance = null;
let yearlyChartInstance = null;

let allExpenses = [];

let monthInitialized = false;


// ==========================================
// 5. DATE HELPER FUNCTIONS
// ==========================================

// Convert an expense date into YYYY-MM-DD.
// Using the date portion avoids timezone shifting.

function getExpenseDate(expense) {
    const rawDate = expense.date || expense.created_at;

    if (!rawDate) return null;

    const dateString = String(rawDate).substring(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return null;
    }

    const [year, month, day] = dateString.split("-").map(Number);

    const date = new Date(year, month - 1, day);

    if (
        date.getFullYear() !== year ||
        date.getMonth() !== month - 1 ||
        date.getDate() !== day
    ) {
        return null;
    }

    return {
        year,
        month,
        day,
        monthKey: `${year}-${String(month).padStart(2, "0")}`
    };
}


// Get today's month in YYYY-MM format.

function getCurrentMonth() {
    const today = new Date();

    return `${today.getFullYear()}-${String(
        today.getMonth() + 1
    ).padStart(2, "0")}`;
}


// Automatically select the best month to display.

function initializeSelectedMonth() {
    if (!analyticsMonth || monthInitialized) return;

    const currentMonth = getCurrentMonth();

    const monthsWithExpenses = allExpenses
        .map(expense => getExpenseDate(expense))
        .filter(Boolean)
        .map(date => date.monthKey);

    const uniqueMonths = [...new Set(monthsWithExpenses)].sort();

    if (uniqueMonths.includes(currentMonth)) {
        analyticsMonth.value = currentMonth;
    } else if (uniqueMonths.length > 0) {
        analyticsMonth.value = uniqueMonths[uniqueMonths.length - 1];
    } else {
        analyticsMonth.value = currentMonth;
    }

    monthInitialized = true;
}


// ==========================================
// 6. CURRENCY SELECTOR
// ==========================================

if (currencySelector) {
    currencySelector.addEventListener("change", function () {

        selectedCurrency = currencySelector.value;

        if (amountLabel) {
            amountLabel.textContent =
                `Amount in (${selectedCurrency})`;
        }

        refreshDashboard();
    });
}


// ==========================================
// 7. DISPLAY EXPENSES IN THE TABLE
// ==========================================

function displayExpenses(expenses) {

    if (!expensesList) return;

    expensesList.replaceChildren();

    if (expenses.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 7;
        cell.textContent = "No expenses found.";

        row.appendChild(cell);
        expensesList.appendChild(row);

        return;
    }

    expenses.forEach(function (expense, index) {

        const row = document.createElement("tr");

        const serialCell = document.createElement("td");
        serialCell.textContent = index + 1;

        const idCell = document.createElement("td");
        idCell.textContent = expense.id;

        const dateCell = document.createElement("td");
        dateCell.textContent = expense.date || "N/A";

        const categoryCell = document.createElement("td");
        categoryCell.textContent = expense.category;

        const amountCell = document.createElement("td");
        amountCell.textContent = formatCurrency(expense.amount);

        const descriptionCell = document.createElement("td");
        descriptionCell.textContent =
            expense.description || "N/A";

        const deleteCell = document.createElement("td");
        const deleteButton = document.createElement("button");

        deleteButton.textContent = "Delete";
        deleteButton.type = "button";

        deleteButton.addEventListener("click", function () {
            deleteExpense(expense.id);
        });

        deleteCell.appendChild(deleteButton);

        row.append(
            serialCell,
            idCell,
            dateCell,
            categoryCell,
            amountCell,
            descriptionCell,
            deleteCell
        );

        expensesList.appendChild(row);
    });
}


// ==========================================
// 8. GET EXPENSES FROM FLASK
// ==========================================

// The table can be filtered.
// Charts always use the complete expense history.

async function getExpenses(filtered = true) {

    let url = `${API_URL}/api/expenses`;

    if (
        filtered &&
        categoryFilter &&
        categoryFilter.value
    ) {
        url += `?category=${encodeURIComponent(categoryFilter.value)}`;
    }

    const response = await fetch(url, {
    credentials: "include"
});
    
    

    if (!response.ok) {
        throw new Error("Unable to retrieve expenses.");
    }

    return await response.json();
}

// ==========================================
// 9. GET GENERAL EXPENSE SUMMARY
// ==========================================

async function getSummary() {

    const response = await fetch(
        `${API_URL}/api/expenses/summary`,
        {
            credentials: "include"
        }
    );

    if (!response.ok) {
        throw new Error("Unable to retrieve expense summary.");
    }

    const summary = await response.json();

    const total = Number(summary.total_expenses) || 0;
    const count = Number(summary.expense_count) || 0;

    const average = count > 0 ? total / count : 0;

    // Dashboard summary cards

    if (totalExpenses) {
        totalExpenses.textContent = formatCurrency(total);
    }

    if (expenseCount) {
        expenseCount.textContent = count;
    }

    // General analytics

    if (analyticsTotal) {
        analyticsTotal.textContent = formatCurrency(total);
    }

    if (analyticsAverage) {
        analyticsAverage.textContent = formatCurrency(average);
    }

    // Spending by category

    if (categoryTotals) {

        categoryTotals.replaceChildren();

        const categories = summary.category_totals || {};

        if (Object.keys(categories).length === 0) {

            const message = document.createElement("p");
            message.textContent = "No category spending recorded.";

            categoryTotals.appendChild(message);

        } else {

            for (const [category, amount] of Object.entries(categories)) {

                const row = document.createElement("div");
                row.classList.add("category-row");

                const name = document.createElement("span");
                name.textContent = category;

                const value = document.createElement("span");
                value.textContent = formatCurrency(amount);

                row.append(name, value);

                categoryTotals.appendChild(row);
            }
        }
    }
}
// ==========================================
// 10. CALCULATE MONTHLY ANALYTICS
// ==========================================

// Monthly information is calculated from allExpenses.
// This means old records are included automatically.

function getMonthlyAnalytics() {

    if (!analyticsMonth || !analyticsMonth.value) return;

    const selectedMonth = analyticsMonth.value;

    const monthlyExpenses = allExpenses.filter(function (expense) {

        const date = getExpenseDate(expense);

        return date && date.monthKey === selectedMonth;
    });

    const categoryTotalsForMonth = {};
    const dailyTotalsForMonth = {};

    let total = 0;

    monthlyExpenses.forEach(function (expense) {

        const date = getExpenseDate(expense);

        if (!date) return;

        const amount = Number(expense.amount) || 0;

        total += amount;

        const category = expense.category || "Other";

        categoryTotalsForMonth[category] =
            (categoryTotalsForMonth[category] || 0) + amount;

        dailyTotalsForMonth[date.day] =
            (dailyTotalsForMonth[date.day] || 0) + amount;
    });

    const count = monthlyExpenses.length;

    const average = count > 0 ? total / count : 0;

    // Monthly summary cards

    if (monthlyTotal) {
        monthlyTotal.textContent = formatCurrency(total);
    }

    if (monthlyCount) {
        monthlyCount.textContent = count;
    }

    if (monthlyAverage) {
        monthlyAverage.textContent = formatCurrency(average);
    }

    // Monthly category totals

    if (monthlyCategoryTotals) {

        monthlyCategoryTotals.replaceChildren();

        if (Object.keys(categoryTotalsForMonth).length === 0) {

            const message = document.createElement("p");
            message.textContent = "No category spending recorded for this month.";

            monthlyCategoryTotals.appendChild(message);

        } else {

            for (const [category, amount] of Object.entries(
                categoryTotalsForMonth
            )) {

                const row = document.createElement("div");
                row.classList.add("category-row");

                const name = document.createElement("span");
                name.textContent = category;

                const value = document.createElement("span");
                value.textContent = formatCurrency(amount);

                row.append(name, value);
                monthlyCategoryTotals.appendChild(row);
            }
        }
    }

    // Prepare daily data

    const selectedYear = Number(selectedMonth.split("-")[0]);
    const selectedMonthNumber = Number(selectedMonth.split("-")[1]);

    const daysInMonth = new Date(
        selectedYear,
        selectedMonthNumber,
        0
    ).getDate();

    const dailyLabels = [];
    const dailyAmounts = [];

    for (let day = 1; day <= daysInMonth; day++) {

        dailyLabels.push(`Day ${day}`);
        dailyAmounts.push(dailyTotalsForMonth[day] || 0);
    }

    // Draw the first two charts

    createDailyChart(dailyLabels, dailyAmounts);

    createMonthlyCategoryChart(categoryTotalsForMonth);
}


// ==========================================
// 11. DAILY SPENDING BAR CHART
// ==========================================

function createDailyChart(labels, amounts) {

    if (!dailySpendingChart) return;

    if (typeof Chart === "undefined") {
        console.error("Chart.js is not loaded.");
        return;
    }

    if (dailyChartInstance) {
        dailyChartInstance.destroy();
    }

    dailyChartInstance = new Chart(
        dailySpendingChart,
        {
            type: "bar",

            data: {
                labels: labels,

                datasets: [{
                    label: "Daily Spending",
                    data: amounts,
                    backgroundColor: "#059997",
                    borderRadius: 6,
                    barThickness: 18
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: false
                    },

                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return formatCurrency(context.raw);
                            }
                        }
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true,

                        ticks: {
                            callback: function (value) {
                                return formatCurrency(value);
                            }
                        }
                    },

                    x: {
                        title: {
                            display: true,
                            text: "Days of the Month"
                        }
                    }
                }
            }
        }
    );
}


// ==========================================
// 12. MONTHLY CATEGORY DOUGHNUT CHART
// ==========================================

function createMonthlyCategoryChart(categories) {

    if (!monthlyCategoryChartCanvas) return;

    if (typeof Chart === "undefined") {
        console.error("Chart.js is not loaded.");
        return;
    }

    const categoryLabels = Object.keys(categories);

    const hasCategoryData = categoryLabels.length > 0;

    const chartLabels = hasCategoryData
        ? categoryLabels
        : ["No spending recorded"];

    const chartAmounts = hasCategoryData
        ? Object.values(categories).map(
            amount => Number(amount) || 0
        )
        : [1];

    if (categoryChartInstance) {
        categoryChartInstance.destroy();
    }

    categoryChartInstance = new Chart(
        monthlyCategoryChartCanvas,
        {
            type: "doughnut",

            data: {
                labels: chartLabels,

                datasets: [{
                    label: "Spending by Category",
                    data: chartAmounts,

                    backgroundColor: hasCategoryData
                        ? [
                            "#059997",
                            "#FFB84D",
                            "#6C63FF",
                            "#F06595",
                            "#20C997",
                            "#FF6B6B",
                            "#4D96FF"
                        ]
                        : ["#E5E7EB"],

                    borderWidth: 2,
                    borderColor: "#ffffff"
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: hasCategoryData,
                        position: "bottom"
                    },

                    tooltip: {
                        enabled: hasCategoryData,

                        callbacks: {
                            label: function (context) {
                                return `${context.label}: ${formatCurrency(context.raw)}`;
                            }
                        }
                    }
                }
            }
        }
    );
}


// ==========================================
// 13. YEARLY SPENDING BAR CHART
// ==========================================

// Uses the complete expense history.
// Displays January to December for the selected year.

function createYearlyChart() {

    if (!yearlySpendingChartCanvas) return;

    if (typeof Chart === "undefined") return;

    const selectedYear = analyticsMonth && analyticsMonth.value
        ? Number(analyticsMonth.value.split("-")[0])
        : new Date().getFullYear();

    const monthNames = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December"
    ];

    const monthlyAmounts = new Array(12).fill(0);

    allExpenses.forEach(function (expense) {

        const date = getExpenseDate(expense);

        if (!date || date.year !== selectedYear) return;

        monthlyAmounts[date.month - 1] +=
            Number(expense.amount) || 0;
    });

    if (yearlyChartInstance) {
        yearlyChartInstance.destroy();
    }

    yearlyChartInstance = new Chart(
        yearlySpendingChartCanvas,
        {
            type: "bar",

            data: {
                labels: monthNames,

                datasets: [{
                    label: `Spending in ${selectedYear}`,
                    data: monthlyAmounts,
                    backgroundColor: "#6C63FF",
                    borderRadius: 6
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: false
                    },

                    tooltip: {
                        callbacks: {
                            label: function (context) {
                                return formatCurrency(context.raw);
                            }
                        }
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true,

                        ticks: {
                            callback: function (value) {
                                return formatCurrency(value);
                            }
                        }
                    },

                    x: {
                        title: {
                            display: true,
                            text: "Months of the Year"
                        }
                    }
                }
            }
        }
    );
}


// ==========================================
// 14. ADD A NEW EXPENSE
// ==========================================

if (expenseForm) {

    expenseForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const amountInput = document.getElementById("amount");
        const categoryInput = document.getElementById("category");
        const descriptionInput = document.getElementById("description");

        const amount = Number(amountInput.value);
        const category = categoryInput.value;
        const description = descriptionInput.value.trim();

        if (!amount || amount <= 0) {
            alert("Please enter a valid amount.");
            return;
        }

        if (!category) {
            alert("Please select a category.");
            return;
        }

        if (!description) {
            alert("Please enter a description.");
            return;
        }

        const expenseData = {
            amount: amount,
            category: category,
            description: description
        };

        try {

       const response = await fetch(
    `${API_URL}/api/expenses`,
    {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(expenseData)
    }
);

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || "Could not add expense."
                );
            }

            expenseForm.reset();

            if (successMessage) {
                successMessage.textContent =
                    "Expense added successfully!";

                successMessage.style.display = "block";
            }

            await refreshDashboard();

        } catch (error) {

            console.error("Add expense error:", error);
            alert(error.message);
        }
    });
}


// ==========================================
// 15. DELETE AN EXPENSE
// ==========================================

async function deleteExpense(id) {

    const confirmDelete = confirm(
        "Are you sure you want to delete this expense?"
    );

    if (!confirmDelete) return;

    try {
const response = await fetch(
    `${API_URL}/api/expenses/${id}`,
    {
        method: "DELETE",
        credentials: "include"
    }
);

if (!response.ok) {
    throw new Error("Could not delete expense.");
}

        await refreshDashboard();

        // SUCCESS MESSAGE
        if (successMessage) {
            successMessage.textContent =
                "Expense deleted successfully!";

            successMessage.style.display = "block";
        }

    } catch (error) {

        console.error("Delete error:", error);
        alert(error.message);
    }
}


// ==========================================
// 16. CATEGORY FILTER
// ==========================================

if (categoryFilter) {

    categoryFilter.addEventListener("change", async function () {

        try {

            const filteredExpenses = await getExpenses(true);

            displayExpenses(filteredExpenses);

        } catch (error) {

            console.error("Filter error:", error);

            if (expensesList) {
                expensesList.innerHTML =
                    '<tr><td colspan="7">Unable to filter expenses.</td></tr>';
            }
        }
    });
}


// ==========================================
// 17. MONTH SELECTION
// ==========================================

if (analyticsMonth) {

    analyticsMonth.addEventListener("change", function () {

        // Update daily and category charts
        getMonthlyAnalytics();

        // Update yearly chart for the selected year
        createYearlyChart();
    });
}
// ==========================================
// DASHBOARD LOADING AND ERROR STATES
// ==========================================

function showLoadingState() {

    if (expensesList) {
        expensesList.innerHTML = `
            <tr>
                <td colspan="7" class="loading-message">
                    Loading expenses...
                </td>
            </tr>
        `;
    }
}

function showErrorState() {

    if (expensesList) {
        expensesList.innerHTML = `
            <tr>
                <td colspan="7" class="error-message">
                    Unable to load expenses. Please try again.
                </td>
            </tr>
        `;
    }
}

// ==========================================
// 18. REFRESH THE ENTIRE DASHBOARD
// ==========================================

async function refreshDashboard() {

    try {

        showLoadingState();

        // Retrieve filtered expenses for the table

        const filteredExpenses = await getExpenses(true);

        displayExpenses(filteredExpenses);

        // Retrieve complete expense history

        allExpenses = await getExpenses(false);

        // Select initial month

        initializeSelectedMonth();

        // Refresh general summary

        await getSummary();

        // Refresh monthly analytics

        getMonthlyAnalytics();

        // Refresh yearly chart

        createYearlyChart();

    } catch (error) {

        console.error("Dashboard refresh error:", error);

        if (expensesList && expensesList.children.length === 0) {
            showErrorState();
        }

        alert(error.message);
    }
}
// ==========================================
// 19. START THE APPLICATION
// ==========================================

// ==========================================
// 19. START THE APPLICATION
// ==========================================

async function startDashboard() {

    try {

        const response = await fetch(
            `${API_URL}/api/me`,
            {
                credentials: "include"
            }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Unable to identify the logged-in user.");
        }
        const welcomeUser = document.getElementById("welcome-user");

const result = await response.json();

if (welcomeUser) {
    welcomeUser.textContent =
        `Welcome, ${result.user.fullname}! 👋`;
}


        await refreshDashboard();

    } catch (error) {

        console.error("Dashboard initialization error:", error);
        alert(error.message);

    }
}

startDashboard();

// ==========================================
// PRINT FINANCIAL EXPENSE REPORT
// ==========================================

const printExpensesButton = document.getElementById("print-expenses-btn");

if (printExpensesButton) {

    printExpensesButton.addEventListener("click", function () {

        const printDate = document.getElementById("print-date");
        const categoryFilter = document.getElementById("category-filter");

        if (printDate) {

            const selectedCategory = categoryFilter
                ? categoryFilter.value
                : "";

            printDate.textContent =
                "Report generated: " + new Date().toLocaleString() +
                " | Category: " + (selectedCategory || "All Categories");
        }

        window.print();

    });

}


// ==========================================
// PREPARE ALL CHARTS FOR PRINTING
// ==========================================

(function () {

    const expenseChartIds = [
        "daily-spending-chart",
        "monthly-category-chart",
        "yearly-spending-chart"
    ];

    window.addEventListener("beforeprint", function () {

        if (!window.Chart) return;

        expenseChartIds.forEach(function (chartId) {

            const canvas = document.getElementById(chartId);

            const chart = canvas
                ? window.Chart.getChart(canvas)
                : null;

            if (chart) {
                chart.resize(1000, 330);
                chart.update("none");
            }

        });

    });

    window.addEventListener("afterprint", function () {

        if (!window.Chart) return;

        expenseChartIds.forEach(function (chartId) {

            const canvas = document.getElementById(chartId);

            const chart = canvas
                ? window.Chart.getChart(canvas)
                : null;

            if (chart) {
                chart.resize();
            }

        });

    });

})();

