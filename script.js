
(function () {
    "use strict";

    /* =====================================================
       1. CONFIGURATION & CONSTANTS
       ===================================================== */

    // Transaction Categories
    var CATS = {
        Food: ["🍜", "#c98a5b"],
        Transport: ["🚆", "#6fa8c0"],
        Rent: ["🏠", "#8a5f4b"],
        Bills: ["💡", "#d9b44a"],
        Shopping: ["🛍️", "#b783a6"],
        Health: ["💊", "#6fae98"],
        Salary: ["💼", "#5b8a72"],
        Other: ["📦", "#9a948a"]
    };

    var NAMES = Object.keys(CATS);

    // LocalStorage Keys
    var K = "ledgerly:v1";
    var KB = "ledgerly:budget";
    var KT = "ledgerly:theme";

    // Application State
    var items = [];
    var budget = 0;
    var lastDel = null;
    var tmr;
    var shown = 0;

    // Currency Formatter
    var fmt = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    });

    // DOM Helper
    var $ = function (id) {
        return document.getElementById(id);
    };

    // SVG Namespace
    var NS = "http://www.w3.org/2000/svg";


    /* =====================================================
       2. LOCAL STORAGE MANAGEMENT
       ===================================================== */

    // Retrieve Stored Data
    function get(k) {
        try {
            return localStorage.getItem(k);
        } catch (e) {
            return null;
        }
    }

    // Store Data
    function put(k, v) {
        try {
            localStorage.setItem(k, v);
        } catch (e) {}
    }

    // Save Transactions
    function save() {
        put(K, JSON.stringify(items));
    }


    /* =====================================================
       3. DATE & DOM UTILITIES
       ===================================================== */

    // Get Today's Date
    function today() {
        var d = new Date();

        d.setMinutes(
            d.getMinutes() - d.getTimezoneOffset()
        );

        return d.toISOString().slice(0, 10);
    }

    // Extract Year-Month
    function mkey(s) {
        return s.slice(0, 7);
    }

    // Create HTML Element
    function el(t, c, x) {
        var e = document.createElement(t);

        if (c) {
            e.className = c;
        }

        if (x != null) {
            e.textContent = x;
        }

        return e;
    }


    /* =====================================================
       4. BALANCE ANIMATION
       ===================================================== */

    function countTo(node, to) {
        var from = shown;

        shown = to;

        if (
            matchMedia("(prefers-reduced-motion: reduce)").matches ||
            from === to
        ) {
            node.textContent = fmt.format(to);
            return;
        }

        var t0 = performance.now();

        (function step(t) {
            var p = Math.min((t - t0) / 600, 1);
            var e = 1 - Math.pow(1 - p, 3);

            node.textContent = fmt.format(
                from + (to - from) * e
            );

            if (p < 1) {
                requestAnimationFrame(step);
            }
        })(t0);
    }


    /* =====================================================
       5. FINANCIAL SUMMARY & BUDGET CALCULATIONS
       ===================================================== */

    function summary() {
        var inc = 0;
        var exp = 0;

        var cm = mkey(today());

        var mi = 0;
        var me = 0;

        // Calculate Income and Expenses
        items.forEach(function (t) {
            var v = t.amount;

            if (t.type === "income") {
                inc += v;

                if (mkey(t.date) === cm) {
                    mi += v;
                }
            } else {
                exp += v;

                if (mkey(t.date) === cm) {
                    me += v;
                }
            }
        });

        // Update Financial Summary
        countTo($("balance"), inc - exp);

        $("income").textContent = fmt.format(inc);
        $("expense").textContent = fmt.format(exp);
        $("saved").textContent = fmt.format(mi - me);


        /* Budget Progress Calculation */

        var pct = budget > 0
            ? (me / budget) * 100
            : 0;

        var f = $("mfill");

        f.style.width = Math.min(pct, 100) + "%";

        // Budget Status Colors
        f.style.background =
            pct >= 100
                ? "var(--expense)"
                : pct >= 80
                    ? "var(--warn)"
                    : "var(--ok)";

        // Accessible Progress Value
        $("meter").setAttribute(
            "aria-valuenow",
            Math.round(Math.min(pct, 100))
        );

        // Budget Information
        $("bnote").textContent =
            budget > 0
                ? (
                    pct >= 100
                        ? "Over budget by " +
                          fmt.format(me - budget) +
                          " this month."
                        : fmt.format(me) +
                          " of " +
                          fmt.format(budget) +
                          " used. " +
                          fmt.format(budget - me) +
                          " left."
                )
                : "Set a limit to see how much of it you have used this month.";
    }


    /* =====================================================
       6. DONUT CHART - SPENDING BY CATEGORY
       ===================================================== */

    function donut() {
        var svg = $("donut");
        var lg = $("legend");

        svg.textContent = "";
        lg.textContent = "";

        var tot = {};
        var sum = 0;

        // Calculate Category-wise Expenses
        items.forEach(function (t) {
            if (t.type === "expense") {
                tot[t.cat] = (tot[t.cat] || 0) + t.amount;
                sum += t.amount;
            }
        });

        $("dtotal").textContent = fmt.format(sum);

        // Background Circle
        var bg = document.createElementNS(NS, "circle");

        bg.setAttribute("cx", 21);
        bg.setAttribute("cy", 21);
        bg.setAttribute("r", 15.9155);

        bg.style.stroke = "var(--line)";

        svg.appendChild(bg);

        // Sort Categories by Spending
        var keys = Object.keys(tot).sort(function (a, b) {
            return tot[b] - tot[a];
        });

        // Empty Chart State
        if (!keys.length) {
            lg.appendChild(
                el(
                    "li",
                    "empty",
                    "Add an expense to see your spending split."
                )
            );

            return;
        }

        var off = 25;

        // Generate Donut Segments
        keys.forEach(function (k) {
            var p = (tot[k] / sum) * 100;

            var c = document.createElementNS(NS, "circle");

            c.setAttribute("cx", 21);
            c.setAttribute("cy", 21);
            c.setAttribute("r", 15.9155);

            c.style.stroke = CATS[k][1];

            c.style.strokeDasharray =
                Math.max(p - 0.6, 0.1) +
                " " +
                (100 - Math.max(p - 0.6, 0.1));

            c.style.strokeDashoffset = off;

            svg.appendChild(c);

            off -= p;


            // Generate Legend Item
            var li = el("li");
            var l = el("span");
            var i = el("i");

            i.style.background = CATS[k][1];

            l.append(i, k);

            li.append(
                l,
                el(
                    "span",
                    null,
                    fmt.format(tot[k]) +
                    " (" +
                    Math.round(p) +
                    "%)"
                )
            );

            lg.appendChild(li);
        });
    }


    /* =====================================================
       7. SIX-MONTH INCOME & EXPENSE TREND
       ===================================================== */

    function trend() {
        var box = $("trend");

        box.textContent = "";

        var now = new Date();
        var ms = [];

        // Generate Previous Six Months
        for (var i = 5; i >= 0; i--) {
            var d = new Date(
                now.getFullYear(),
                now.getMonth() - i,
                1
            );

            ms.push({
                k:
                    d.getFullYear() +
                    "-" +
                    String(d.getMonth() + 1).padStart(2, "0"),

                n: d.toLocaleDateString("en-IN", {
                    month: "short"
                }),

                i: 0,
                o: 0
            });
        }

        // Calculate Monthly Transactions
        items.forEach(function (t) {
            ms.forEach(function (m) {
                if (m.k === mkey(t.date)) {
                    if (t.type === "income") {
                        m.i += t.amount;
                    } else {
                        m.o += t.amount;
                    }
                }
            });
        });

        // Find Maximum Value for Scaling
        var mx = Math.max.apply(
            null,
            ms.map(function (m) {
                return Math.max(m.i, m.o);
            }).concat([1])
        );

        var desc = [];

        // Generate Monthly Chart Bars
        ms.forEach(function (m) {
            var c = el("div", "mon");
            var p = el("div", "pair");

            var a = el("b", "in");
            var b = el("b", "out");

            // Income Bar
            a.style.height = (m.i / mx * 100) + "%";
            a.title = "Income " + fmt.format(m.i);

            // Expense Bar
            b.style.height = (m.o / mx * 100) + "%";
            b.title = "Expenses " + fmt.format(m.o);

            p.append(a, b);

            c.append(
                p,
                el("span", null, m.n)
            );

            box.appendChild(c);

            desc.push(
                m.n +
                ": income " +
                fmt.format(m.i) +
                ", expenses " +
                fmt.format(m.o)
            );
        });

        // Accessible Chart Description
        box.setAttribute(
            "aria-label",
            "Income and expenses by month. " + desc.join(". ")
        );
    }


    /* =====================================================
       8. TRANSACTION HISTORY & FILTERING
       ===================================================== */

    function list() {
        var ul = $("list");

        ul.textContent = "";

        // Get Filter Values
        var ft = $("ftype").value;
        var fc = $("fcat").value;

        var q = $("q").value.trim().toLowerCase();

        // Filter and Sort Transactions
        var rows = items
            .filter(function (t) {
                return (
                    (ft === "all" || t.type === ft) &&
                    (fc === "all" || t.cat === fc) &&
                    (
                        !q ||
                        t.desc.toLowerCase().indexOf(q) > -1
                    )
                );
            })
            .sort(function (a, b) {
                return a.date < b.date
                    ? 1
                    : a.date > b.date
                        ? -1
                        : b.id - a.id;
            });


        // Empty Transaction State
        if (!rows.length) {
            var li = el("li", "empty");

            var p = el(
                "p",
                null,
                items.length
                    ? "No transactions match your search or filters."
                    : "No transactions yet. Add your first one using the form."
            );

            p.style.margin = 0;

            li.appendChild(p);

            // Sample Transactions Button
            if (!items.length) {
                var s = el(
                    "button",
                    "btn ghost",
                    "Add sample transactions"
                );

                s.type = "button";
                s.onclick = samples;

                li.appendChild(s);
            }

            ul.appendChild(li);

            return;
        }


        /* Render Transaction Items */

        rows.forEach(function (t) {
            var li = el("li", "item " + t.type);

            // Category Icon
            var ic = el(
                "span",
                "ico",
                CATS[t.cat][0]
            );

            ic.style.background = CATS[t.cat][1] + "33";

            ic.setAttribute("aria-hidden", "true");


            // Transaction Description
            var n = el("div", "name", t.desc);

            // Transaction Date and Category
            var s = el(
                "div",
                "sub",
                t.cat +
                ", " +
                new Date(t.date + "T00:00").toLocaleDateString(
                    "en-IN",
                    {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                    }
                )
            );

            var mid = el("div");

            mid.append(n, s);


            // Transaction Amount
            var v = el(
                "div",
                "val",
                (t.type === "income" ? "+" : "−") +
                fmt.format(t.amount)
            );


            // Delete Button
            var d = el("button", "del", "Delete");

            d.type = "button";

            d.setAttribute(
                "aria-label",
                "Delete " + t.desc
            );

            d.onclick = function () {
                lastDel = t;

                items = items.filter(function (x) {
                    return x.id !== t.id;
                });

                save();
                render();

                toast("Deleted “" + t.desc + "”");
            };


            // Append Transaction Elements
            li.append(ic, mid, v, d);

            ul.appendChild(li);
        });
    }


    /* =====================================================
       9. TOAST NOTIFICATION & UNDO FUNCTIONALITY
       ===================================================== */

    function toast(m) {
        $("tmsg").textContent = m;

        $("toast").classList.add("show");

        clearTimeout(tmr);

        tmr = setTimeout(function () {
            $("toast").classList.remove("show");
            lastDel = null;
        }, 6000);
    }


    // Undo Deleted Transaction
    $("undo").onclick = function () {
        if (lastDel) {
            items.push(lastDel);

            lastDel = null;

            save();
            render();
        }

        $("toast").classList.remove("show");
    };


    /* =====================================================
       10. MAIN RENDER FUNCTION
       ===================================================== */

    function render() {
        summary();
        donut();
        trend();
        list();
    }


    /* =====================================================
       11. SAMPLE TRANSACTION GENERATOR
       ===================================================== */

    function samples() {
        var b = Date.now();
        var n = new Date();

        // Sample Transaction Data
        var r = [
            [0, "Monthly salary", 52000, "income", "Salary", 1],
            [0, "Room rent", 14000, "expense", "Rent", 2],
            [0, "Groceries", 3250.5, "expense", "Food", 4],
            [0, "Train pass", 720, "expense", "Transport", 5],
            [0, "Electricity bill", 1480, "expense", "Bills", 6],
            [0, "Pharmacy", 460, "expense", "Health", 7],
            [0, "New headphones", 2999, "expense", "Shopping", 8],

            [1, "Monthly salary", 52000, "income", "Salary", 1],
            [1, "Room rent", 14000, "expense", "Rent", 2],
            [1, "Groceries", 4100, "expense", "Food", 9],
            [1, "Internet", 799, "expense", "Bills", 10],
            [1, "Weekend trip", 5200, "expense", "Other", 18],

            [2, "Monthly salary", 50000, "income", "Salary", 1],
            [2, "Room rent", 14000, "expense", "Rent", 2],
            [2, "Groceries", 3800, "expense", "Food", 11],
            [2, "Shoes", 2400, "expense", "Shopping", 15],

            [3, "Monthly salary", 50000, "income", "Salary", 1],
            [3, "Room rent", 14000, "expense", "Rent", 2],
            [3, "Groceries", 3500, "expense", "Food", 12],
            [3, "Doctor visit", 900, "expense", "Health", 20],

            [4, "Monthly salary", 48000, "income", "Salary", 1],
            [4, "Room rent", 13000, "expense", "Rent", 2],
            [4, "Groceries", 3300, "expense", "Food", 12],

            [5, "Monthly salary", 48000, "income", "Salary", 1],
            [5, "Room rent", 13000, "expense", "Rent", 2],
            [5, "Groceries", 3100, "expense", "Food", 12]
        ];


        // Generate Dates and Transactions
        r.forEach(function (x, i) {
            var d = new Date(
                n.getFullYear(),
                n.getMonth() - x[0],
                Math.min(x[5], 28)
            );

            if (d > n) {
                d = n;
            }

            d.setMinutes(
                d.getMinutes() - d.getTimezoneOffset()
            );

            items.push({
                id: b + i,
                desc: x[1],
                amount: x[2],
                type: x[3],
                cat: x[4],
                date: d.toISOString().slice(0, 10)
            });
        });


        // Default Budget
        if (!budget) {
            budget = 30000;

            $("budget").value = budget;

            put(KB, budget);
        }

        save();
        render();
    }


    /* =====================================================
       12. ADD TRANSACTION FORM
       ===================================================== */

    $("form").addEventListener("submit", function (e) {
        e.preventDefault();

        var f = e.target;

        var desc = f.desc.value.trim();
        var amt = parseFloat(f.amt.value);

        var err = $("err");


        // Validate Description
        if (!desc) {
            err.textContent = "Enter a description.";

            f.desc.focus();

            return;
        }


        // Validate Amount
        if (!(amt > 0)) {
            err.textContent = "Enter an amount greater than zero.";

            f.amt.focus();

            return;
        }


        // Validate Date
        if (!f.date.value) {
            err.textContent = "Choose a date.";

            f.date.focus();

            return;
        }


        // Clear Error Message
        err.textContent = "";


        // Create New Transaction
        items.push({
            id: Date.now(),
            desc: desc,
            amount: Math.round(amt * 100) / 100,
            type: f.type.value,
            cat: f.cat.value,
            date: f.date.value
        });


        // Save and Update Dashboard
        save();
        render();


        // Reset Form Fields
        f.desc.value = "";
        f.amt.value = "";

        f.desc.focus();
    });


    /* =====================================================
       13. MONTHLY BUDGET SETTINGS
       ===================================================== */

    $("setb").onclick = function () {
        budget = Math.max(
            0,
            parseFloat($("budget").value) || 0
        );

        put(KB, budget);

        summary();
    };


    /* =====================================================
       14. SEARCH & FILTER EVENT LISTENERS
       ===================================================== */

    ["q", "ftype", "fcat"].forEach(function (i) {
        $(i).addEventListener("input", list);
    });


    /* =====================================================
       15. DARK MODE & LIGHT MODE
       ===================================================== */

    function theme(t) {
        document.documentElement.setAttribute(
            "data-theme",
            t
        );

        var b = $("theme");

        b.setAttribute(
            "aria-pressed",
            t === "dark"
        );

        b.textContent =
            t === "dark"
                ? "Light mode"
                : "Dark mode";

        put(KT, t);
    }


    // Toggle Theme
    $("theme").onclick = function () {
        theme(
            document.documentElement.getAttribute("data-theme") === "dark"
                ? "light"
                : "dark"
        );
    };


    /* =====================================================
       16. CATEGORY DROPDOWN INITIALIZATION
       ===================================================== */

    // Transaction Category Dropdown
    NAMES.forEach(function (c) {
        var o = el("option", null, c);

        o.value = c;

        $("cat").appendChild(o);
    });


    // Category Filter Dropdown
    var all = el("option", null, "All categories");

    all.value = "all";

    $("fcat").appendChild(all);


    NAMES.forEach(function (c) {
        var o = el("option", null, c);

        o.value = c;

        $("fcat").appendChild(o);
    });


    /* =====================================================
       17. APPLICATION INITIALIZATION
       ===================================================== */

    // Load Saved Transactions
    try {
        var raw = get(K);

        if (raw) {
            var d = JSON.parse(raw);

            if (Array.isArray(d)) {
                items = d.filter(function (t) {
                    return CATS[t.cat];
                });
            }
        }
    } catch (e) {}


    // Load Saved Budget
    budget = parseFloat(get(KB)) || 0;

    if (budget) {
        $("budget").value = budget;
    }


    // Set Default Transaction Date
    $("date").value = today();


    // Load Saved Theme or System Preference
    theme(
        get(KT) ||
        (
            matchMedia("(prefers-color-scheme: dark)").matches
                ? "dark"
                : "light"
        )
    );


    // Initialize Application Data
    if (get(K) === null) {
        samples();
    } else {
        render();
    }

})();
