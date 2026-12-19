

(() => {
  "use strict";

  /* =====================================
     1. CONFIGURATION
  ===================================== */

  const CATS = {
    Food: {
      emoji: "🍔",
      color: "#f2a65a"
    },
    Transport: {
      emoji: "🚗",
      color: "#5b9bea"
    },
    Rent: {
      emoji: "🏠",
      color: "#9675dc"
    },
    Bills: {
      emoji: "💡",
      color: "#e6c34f"
    },
    Shopping: {
      emoji: "🛍️",
      color: "#e875a8"
    },
    Health: {
      emoji: "❤️",
      color: "#e56b70"
    },
    Salary: {
      emoji: "💰",
      color: "#29b78b"
    },
    Other: {
      emoji: "📦",
      color: "#8c98aa"
    }
  };

  const STORAGE_ITEMS = "ledgerly:v1";
  const STORAGE_BUDGET = "ledgerly:budget";
  const STORAGE_THEME = "ledgerly:theme";

  const $ = id => document.getElementById(id);

  const money = value =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2
    }).format(Number(value) || 0);

  const today = () => {
    const d = new Date();
    const local = new Date(
      d.getTime() - d.getTimezoneOffset() * 60000
    );
    return local.toISOString().slice(0, 10);
  };

  const monthKey = date => date.slice(0, 7);

  const safeRead = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : JSON.parse(value);
    } catch {
      return fallback;
    }
  };

  const safeWrite = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error("Could not save data:", error);
      showToast("Could not save data in this browser.");
    }
  };

  /* =====================================
     2. APPLICATION STATE
  ===================================== */

  let items = safeRead(STORAGE_ITEMS, []);
  let budget = Number(safeRead(STORAGE_BUDGET, 0)) || 0;
  let lastDeleted = null;
  let toastTimer = null;

  if (!Array.isArray(items)) {
    items = [];
  }

  items = items.filter(item =>
    item &&
    typeof item.description === "string" &&
    Number.isFinite(Number(item.amount)) &&
    Number(item.amount) > 0 &&
    ["income", "expense"].includes(item.type) &&
    typeof item.date === "string"
  );

  function saveItems() {
    safeWrite(STORAGE_ITEMS, items);
  }

  /* =====================================
     3. DATE HELPERS
  ===================================== */

  function formatDate(date) {
    const parsed = new Date(date + "T00:00:00");

    return parsed.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function getLastMonths(count) {
    const result = [];
    const current = new Date();

    for (let i = count - 1; i >= 0; i--) {
      const date = new Date(
        current.getFullYear(),
        current.getMonth() - i,
        1
      );

      result.push({
        key: `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`,
        label: date.toLocaleDateString("en-IN", {
          month: "short"
        })
      });
    }

    return result;
  }

  /* =====================================
     4. TOAST NOTIFICATION
  ===================================== */

  function showToast(message, undoAvailable = false) {
    const toast = $("toast");

    $("toastMessage").textContent = message;
    $("undoBtn").style.display =
      undoAvailable ? "inline-block" : "none";

    toast.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3500);
  }

  /* =====================================
     5. BALANCE SUMMARY
  ===================================== */

  function summary() {
    const totalIncome = items
      .filter(item => item.type === "income")
      .reduce((sum, item) => sum + Number(item.amount), 0);

    const totalExpenses = items
      .filter(item => item.type === "expense")
      .reduce((sum, item) => sum + Number(item.amount), 0);

    const currentMonth = monthKey(today());

    const monthlyIncome = items
      .filter(item =>
        item.type === "income" &&
        monthKey(item.date) === currentMonth
      )
      .reduce((sum, item) => sum + Number(item.amount), 0);

    const monthlyExpenses = items
      .filter(item =>
        item.type === "expense" &&
        monthKey(item.date) === currentMonth
      )
      .reduce((sum, item) => sum + Number(item.amount), 0);

    const balance = totalIncome - totalExpenses;
    const saved = monthlyIncome - monthlyExpenses;

    $("balance").textContent = money(balance);
    $("income").textContent = money(totalIncome);
    $("expenses").textContent = money(totalExpenses);
    $("saved").textContent = money(saved);

    updateBudget(monthlyExpenses);
  }

  /* =====================================
     6. MONTHLY BUDGET
  ===================================== */

  function updateBudget(monthlyExpenses) {
    $("budgetInput").value = budget || "";

    $("budgetSpent").textContent = money(monthlyExpenses);
    $("budgetLimit").textContent = money(budget);

    const progress = $("budgetProgress");

    if (budget <= 0) {
      progress.style.width = "0%";
      progress.className = "progress-fill";

      $("budgetNote").textContent =
        "Set a budget to start tracking your spending.";

      return;
    }

    const percentage = monthlyExpenses / budget * 100;

    progress.style.width = `${Math.min(percentage, 100)}%`;

    progress.className = "progress-fill";

    if (percentage >= 100) {
      progress.classList.add("danger");
      $("budgetNote").textContent =
        "You have exceeded your monthly budget.";
    } else if (percentage >= 80) {
      progress.classList.add("warning");
      $("budgetNote").textContent =
        `${percentage.toFixed(1)}% of your budget has been used.`;
    } else {
      $("budgetNote").textContent =
        `${percentage.toFixed(1)}% of your budget has been used.`;
    }
  }

  $("budgetBtn").addEventListener("click", () => {
    const value = Number($("budgetInput").value);

    if (!Number.isFinite(value) || value < 0) {
      showToast("Enter a valid budget amount.");
      return;
    }

    budget = value;

    safeWrite(STORAGE_BUDGET, budget);

    summary();

    showToast("Monthly budget saved.");
  });

  /* =====================================
     7. DONUT CHART
  ===================================== */

  function renderDonut() {
    const totals = {};

    items
      .filter(item =>
        item.type === "expense" &&
        monthKey(item.date) === monthKey(today())
      )
      .forEach(item => {
        totals[item.category] =
          (totals[item.category] || 0) + Number(item.amount);
      });

    const total = Object.values(totals)
      .reduce((sum, value) => sum + value, 0);

    $("donutTotal").textContent = money(total);

    const chart = $("donutChart");
    const legend = $("categoryLegend");

    if (total <= 0) {
      chart.style.background =
        "conic-gradient(var(--surface-soft) 0deg 360deg)";

      legend.innerHTML =
        '<p class="empty-state">No expenses this month yet.</p>';

      return;
    }

    let currentAngle = 0;
    const segments = [];

    Object.entries(totals).forEach(([category, amount]) => {
      const categoryData = CATS[category] || CATS.Other;

      const angle = amount / total * 360;

      segments.push(
        `${categoryData.color} ${currentAngle}deg ${currentAngle + angle}deg`
      );

      currentAngle += angle;
    });

    chart.style.background =
      `conic-gradient(${segments.join(", ")})`;

    legend.innerHTML = Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => {
        const data = CATS[category] || CATS.Other;

        return `
          <div class="legend-item">
            <div class="legend-name">
              <span
                class="legend-color"
                style="background:${data.color}"
              ></span>
              <span>${data.emoji} ${category}</span>
            </div>
            <span class="legend-value">${money(amount)}</span>
          </div>
        `;
      })
      .join("");
  }

  /* =====================================
     8. MONTHLY TREND CHART
  ===================================== */

  function renderTrend() {
    const months = getLastMonths(6);

    const totals = months.map(month => {
      let income = 0;
      let expense = 0;

      items.forEach(item => {
        if (monthKey(item.date) !== month.key) return;

        if (item.type === "income") {
          income += Number(item.amount);
        } else {
          expense += Number(item.amount);
        }
      });

      return {
        ...month,
        income,
        expense
      };
    });

    const maxValue = Math.max(
      1,
      ...totals.map(item =>
        Math.max(item.income, item.expense)
      )
    );

    $("trendChart").innerHTML = totals.map(item => {
      const incomeHeight =
        item.income / maxValue * 100;

      const expenseHeight =
        item.expense / maxValue * 100;

      return `
        <div class="trend-month">
          <div class="bar-area">
            <div
              class="bar income-bar"
              style="height:${Math.max(incomeHeight, 2)}%"
              title="Income: ${money(item.income)}"
            ></div>

            <div
              class="bar expense-bar"
              style="height:${Math.max(expenseHeight, 2)}%"
              title="Expenses: ${money(item.expense)}"
            ></div>
          </div>

          <span class="month-label">${item.label}</span>
        </div>
      `;
    }).join("");
  }

  /* =====================================
     9. TRANSACTION LIST
  ===================================== */

  function renderTransactions() {
    const search = $("searchInput").value
      .trim()
      .toLowerCase();

    const type = $("typeFilter").value;
    const category = $("categoryFilter").value;

    const filtered = items
      .filter(item => {
        const matchesSearch =
          item.description.toLowerCase().includes(search);

        const matchesType =
          type === "all" || item.type === type;

        const matchesCategory =
          category === "all" || item.category === category;

        return (
          matchesSearch &&
          matchesType &&
          matchesCategory
        );
      })
      .sort((a, b) => {
        const dateCompare = b.date.localeCompare(a.date);

        if (dateCompare !== 0) return dateCompare;

        return Number(b.createdAt || 0) -
          Number(a.createdAt || 0);
      });

    const list = $("transactionList");

    if (filtered.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <div style="font-size:30px;margin-bottom:10px">📭</div>
          <strong>No transactions found</strong>
          <p>Try changing your search or filters.</p>
        </div>
      `;

      return;
    }

    list.innerHTML = filtered.map(item => {
      const data = CATS[item.category] || CATS.Other;

      const sign =
        item.type === "income" ? "+" : "−";

      const amountClass =
        item.type === "income"
          ? "income-amount"
          : "expense-amount";

      return `
        <article class="transaction-item">
          <div class="transaction-left">
            <div class="transaction-icon">
              ${data.emoji}
            </div>

            <div class="transaction-info">
              <strong>${escapeHTML(item.description)}</strong>
              <span>
                ${escapeHTML(item.category)} · ${formatDate(item.date)}
              </span>
            </div>
          </div>

          <div class="transaction-right">
            <span class="transaction-amount ${amountClass}">
              ${sign}${money(item.amount)}
            </span>

            <button
              class="delete-btn"
              type="button"
              data-delete="${escapeHTML(item.id)}"
              aria-label="Delete transaction"
              title="Delete transaction"
            >×</button>
          </div>
        </article>
      `;
    }).join("");
  }

  /* =====================================
     10. HTML ESCAPING
  ===================================== */

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };

      return entities[character];
    });
  }

  /* =====================================
     11. DELETE TRANSACTION
  ===================================== */

  $("transactionList").addEventListener("click", event => {
    const button = event.target.closest("[data-delete]");

    if (!button) return;

    const id = button.dataset.delete;

    const index = items.findIndex(item => item.id === id);

    if (index === -1) return;

    lastDeleted = {
      item: items[index],
      index
    };

    items.splice(index, 1);

    saveItems();
    render();

    showToast("Transaction deleted.", true);
  });

  /* =====================================
     12. UNDO DELETE
  ===================================== */

  $("undoBtn").addEventListener("click", () => {
    if (!lastDeleted) return;

    const { item, index } = lastDeleted;

    if (!items.some(existing => existing.id === item.id)) {
      items.splice(
        Math.min(index, items.length),
        0,
        item
      );
    }

    lastDeleted = null;

    saveItems();
    render();

    $("toast").classList.remove("show");

    showToast("Transaction restored.");
  });

  /* =====================================
     13. ADD TRANSACTION
  ===================================== */

  $("transactionForm").addEventListener("submit", event => {
    event.preventDefault();

    const type = document.querySelector(
      'input[name="type"]:checked'
    ).value;

    const description = $("description").value.trim();
    const amount = Number($("amount").value);
    const date = $("date").value;
    const category = $("category").value;

    const error = $("formError");

    error.textContent = "";

    if (!description) {
      error.textContent = "Enter a description.";
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      error.textContent = "Enter an amount greater than zero.";
      return;
    }

    if (!date || Number.isNaN(Date.parse(date))) {
      error.textContent = "Choose a valid date.";
      return;
    }

    const transaction = {
      id: createId(),
      type,
      description,
      amount,
      date,
      category,
      createdAt: Date.now()
    };

    items.push(transaction);

    saveItems();

    $("transactionForm").reset();
    $("date").value = today();

    $("formError").textContent = "";

    render();

    showToast("Transaction added successfully.");
  });

  function createId() {
    if (window.crypto && crypto.randomUUID) {
      return crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random()
      .toString(36).slice(2)}`;
  }

  /* =====================================
     14. SEARCH AND FILTERS
  ===================================== */

  $("searchInput").addEventListener(
    "input",
    renderTransactions
  );

  $("typeFilter").addEventListener(
    "change",
    renderTransactions
  );

  $("categoryFilter").addEventListener(
    "change",
    renderTransactions
  );

  /* =====================================
     15. DARK MODE
  ===================================== */

  function setTheme(theme) {
    const dark = theme === "dark";

    document.body.classList.toggle("dark", dark);

    $("themeIcon").textContent = dark ? "☀️" : "🌙";

    $("themeText").textContent =
      dark ? "Light mode" : "Dark mode";

    safeWrite(STORAGE_THEME, theme);
  }

  $("themeBtn").addEventListener("click", () => {
    const isDark =
      document.body.classList.contains("dark");

    setTheme(isDark ? "light" : "dark");
  });

  /* =====================================
     16. MAIN RENDER
  ===================================== */

  function render() {
    summary();
    renderDonut();
    renderTrend();
    renderTransactions();
  }


/* =====================================
   SAMPLE TRANSACTIONS
===================================== */

function addSampleTransactions() {
  // Don't add duplicates if transactions already exist
  if (items.length > 0) return;

  const currentDate = new Date();

  function dateAgo(days) {
    const date = new Date(currentDate);
    date.setDate(date.getDate() - days);

    const local = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    );

    return local.toISOString().slice(0, 10);
  }

  const samples = [
    {
      type: "income",
      description: "Monthly Salary",
      amount: 45000,
      category: "Salary",
      date: dateAgo(1)
    },
    {
      type: "expense",
      description: "Grocery Shopping",
      amount: 2500,
      category: "Food",
      date: dateAgo(1)
    },
    {
      type: "expense",
      description: "Electricity Bill",
      amount: 1800,
      category: "Bills",
      date: dateAgo(2)
    },
    {
      type: "expense",
      description: "Monthly Rent",
      amount: 12000,
      category: "Rent",
      date: dateAgo(3)
    },
    {
      type: "expense",
      description: "Petrol",
      amount: 1500,
      category: "Transport",
      date: dateAgo(4)
    },
    {
      type: "expense",
      description: "Shopping Mall",
      amount: 3200,
      category: "Shopping",
      date: dateAgo(5)
    },
    {
      type: "income",
      description: "Freelance Project",
      amount: 8000,
      category: "Salary",
      date: dateAgo(8)
    },
    {
      type: "expense",
      description: "Restaurant Dinner",
      amount: 950,
      category: "Food",
      date: dateAgo(9)
    },
    {
      type: "expense",
      description: "Doctor Appointment",
      amount: 700,
      category: "Health",
      date: dateAgo(11)
    },
    {
      type: "expense",
      description: "Bus and Train",
      amount: 450,
      category: "Transport",
      date: dateAgo(13)
    },
    {
      type: "expense",
      description: "Internet Recharge",
      amount: 799,
      category: "Bills",
      date: dateAgo(16)
    },
    {
      type: "expense",
      description: "Movie Tickets",
      amount: 600,
      category: "Other",
      date: dateAgo(20)
    }
  ];

  items = samples.map(item => ({
    ...item,
    id: createId(),
    createdAt: Date.now()
  }));

  saveItems();
}


  /* =====================================
     17. INITIALIZATION
  ===================================== */


function initialize() {
  $("date").value = today();

  const savedTheme = safeRead(STORAGE_THEME, "light");

  setTheme(savedTheme === "dark" ? "dark" : "light");

  $("budgetInput").value = budget || "";

  // Add demo transactions only when the tracker is empty
  addSampleTransactions();

  // Set a default budget if none exists
  if (budget === 0 && items.length > 0) {
    budget = 30000;
    safeWrite(STORAGE_BUDGET, budget);
  }

  render();
}

initialize();


})();
