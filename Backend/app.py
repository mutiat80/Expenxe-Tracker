from flask import Flask, jsonify, request, session
from flask_cors import CORS
from datetime import datetime
import calendar
import os
import sqlite3
import math

from werkzeug.security import (
    generate_password_hash,
    check_password_hash
)

#  FLASK CONFIGURATION

app = Flask(__name__)

app.secret_key = os.environ.get(
    "SECRET_KEY",
    "dev-secret-key-change-before-deployment"
)

app.config.update(
    SESSION_COOKIE_SECURE=True,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="None"
)

CORS(
    app,
    resources={
        r"/api/*": {
            "origins": "https://expenxe-tracker-fronted.onrender.com"
        }
    },
    supports_credentials=True
)

#  DATABASE SETUP


DATABASE = os.path.join(
    os.path.dirname(__file__),
    "expense_tracker.db"
)


def get_db_connection():

    connection = sqlite3.connect(DATABASE)

    connection.row_factory = sqlite3.Row

    connection.execute("PRAGMA foreign_keys = ON")

    return connection


def initialize_database():

    connection = get_db_connection()

    try:

        # This is to CREATE USERS TABLE

        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fullname TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
        """)

        # THIS IS TO CREATE EXPENSES TABLE

        connection.execute("""
            CREATE TABLE IF NOT EXISTS expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                description TEXT NOT NULL,
                amount REAL NOT NULL,
                category TEXT NOT NULL,
                date TEXT NOT NULL,

                FOREIGN KEY (user_id)
                REFERENCES users(id)
            )
        """)

        # CHECK EXISTING TABLE COLUMNS

        columns = connection.execute(
            "PRAGMA table_info(expenses)"
        ).fetchall()

        column_names = [
            column["name"] for column in columns
        ]

        # ADD USER_ID IF IT DOES NOT EXIST

        if "user_id" not in column_names:

            connection.execute("""
                ALTER TABLE expenses
                ADD COLUMN user_id INTEGER REFERENCES users(id)
            """)

        connection.commit()

    finally:
        connection.close()


initialize_database()

print("DATABASE LOCATION:", DATABASE)
print("DATABASE EXISTS:", os.path.exists(DATABASE))



#  THIS IS EXPENSE CATEGORIES


allowed_categories = [
    "Food",
    "Transport",
    "Education",
    "Entertainment",
    "Health",
    "Family",
    "Social Events",
    "Shopping",
    "Housing",
    "Utilities",
    "Personal Care",
    "Travel",
    "Gifts and Donations",
    "Other"
]



#  HOME ROUTES


@app.route("/")
def home():

    return "Welcome here Mutiat! Your Expense Tracker API is running!"


@app.route("/about")
def about():

    return "This is my Expense Tracker API."



#  USER REGISTRATION


@app.route("/api/register", methods=["POST"])
def register_user():

    data = request.get_json()

    if not isinstance(data, dict):

        return jsonify({
            "message": "No data received"
        }), 400

    fullname = data.get("fullname")
    email = data.get("email")
    password = data.get("password")

    # VALIDATE FULL NAME

    if not isinstance(fullname, str) or not fullname.strip():

        return jsonify({
            "message": "Full name is required"
        }), 400

    fullname = fullname.strip()

    # VALIDATE EMAIL

    if not isinstance(email, str):

        return jsonify({
            "message": "Enter a valid email address"
        }), 400

    email = email.strip().lower()

    if not email or "@" not in email:

        return jsonify({
            "message": "Enter a valid email address"
        }), 400

    # VALIDATE PASSWORD

    if not isinstance(password, str) or len(password) < 8:

        return jsonify({
            "message": "Password must contain at least 8 characters"
        }), 400

    # HASH PASSWORD

    hashed_password = generate_password_hash(password)

    connection = get_db_connection()

    try:

        connection.execute("""
            INSERT INTO users
            (fullname, email, password, created_at)

            VALUES (?, ?, ?, ?)
        """, (
            fullname,
            email,
            hashed_password,
            datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        ))

        connection.commit()

        return jsonify({
            "message": "Account created successfully!"
        }), 201

    except sqlite3.IntegrityError:

        return jsonify({
            "message": "This email is already registered."
        }), 409

    finally:
        connection.close()



#  USER LOGIN


@app.route("/api/login", methods=["POST"])
def login_user():

    data = request.get_json()

    if not isinstance(data, dict):

        return jsonify({
            "message": "No login details received"
        }), 400

    email = data.get("email")
    password = data.get("password")

    if not isinstance(email, str) or not isinstance(password, str):

        return jsonify({
            "message": "Email and password are required"
        }), 400

    email = email.strip().lower()

    if not email or not password:

        return jsonify({
            "message": "Email and password are required"
        }), 400

    connection = get_db_connection()

    try:

        user = connection.execute("""
            SELECT * FROM users
            WHERE email = ?
        """, (email,)).fetchone()

        if user is None:

            return jsonify({
                "message": "Invalid email or password"
            }), 401

        if not check_password_hash(user["password"], password):

            return jsonify({
                "message": "Invalid email or password"
            }), 401

        # CLEAR OLD SESSION

        session.clear()

        # SAVE LOGGED-IN USER ID

        session["user_id"] = user["id"]

        return jsonify({
            "message": "Login successful!",
            "user": {
                "id": user["id"],
                "fullname": user["fullname"],
                "email": user["email"]
            }
        }), 200

    finally:
        connection.close()

        
# GET CURRENT LOGGED-IN USER


@app.route("/api/me", methods=["GET"])
def get_current_user():

    if "user_id" not in session:
        return jsonify({
            "message": "Please log in first"
        }), 401

    connection = get_db_connection()

    try:

        user = connection.execute("""
            SELECT id, fullname, email
            FROM users
            WHERE id = ?
        """, (session["user_id"],)).fetchone()

        if user is None:
            session.clear()

            return jsonify({
                "message": "User account not found"
            }), 404

        return jsonify({
            "user": dict(user)
        }), 200

    finally:
        connection.close()



#  USER LOGOUT

@app.route("/api/logout", methods=["POST"])
def logout_user():

    session.clear()

    return jsonify({
        "message": "Logout successful!"
    }), 200



#  GET EXPENSES


@app.route("/api/expenses", methods=["GET"])
def get_expenses():

    if "user_id" not in session:

        return jsonify({
            "message": "Please log in first"
        }), 401

    category = request.args.get("category")

    connection = get_db_connection()

    try:

        if category:

            user_expenses = connection.execute("""
                SELECT * FROM expenses
                WHERE user_id = ?
                AND category = ?
                ORDER BY id DESC
            """, (
                session["user_id"],
                category
            )).fetchall()

        else:

            user_expenses = connection.execute("""
                SELECT * FROM expenses
                WHERE user_id = ?
                ORDER BY id DESC
            """, (
                session["user_id"],
            )).fetchall()

        return jsonify([
            dict(expense)
            for expense in user_expenses
        ]), 200

    finally:
        connection.close()


#  POST - ADD EXPENSE


@app.route("/api/expenses", methods=["POST"])
def add_expenses():

    if "user_id" not in session:

        return jsonify({
            "message": "Please log in first"
        }), 401

    data = request.get_json()

    if not isinstance(data, dict):

        return jsonify({
            "message": "No data received"
        }), 400

    description = data.get("description")
    amount = data.get("amount")
    category = data.get("category")

    # VALIDATE DESCRIPTION

    if not isinstance(description, str) or not description.strip():

        return jsonify({
            "message": "Description is required"
        }), 400

    description = description.strip()

    if len(description) > 60:

        return jsonify({
            "message": "Description must not exceed 60 characters"
        }), 400

    # VALIDATE AMOUNT

    if amount is None:

        return jsonify({
            "message": "Amount is required"
        }), 400

    try:

        amount = float(amount)

    except (ValueError, TypeError):

        return jsonify({
            "message": "Amount must be a number"
        }), 400

    if not math.isfinite(amount) or amount <= 0:

        return jsonify({
            "message": "Amount must be greater than 0"
        }), 400

    # VALIDATE CATEGORY

    if not isinstance(category, str) or category not in allowed_categories:

        return jsonify({
            "message": "Invalid category"
        }), 400

    connection = get_db_connection()

    try:

        cursor = connection.execute("""
            INSERT INTO expenses
            (user_id, description, amount, category, date)

            VALUES (?, ?, ?, ?, ?)
        """, (
            session["user_id"],
            description,
            amount,
            category,
            datetime.now().strftime("%Y-%m-%d")
        ))

        connection.commit()

        new_expense = connection.execute("""
            SELECT * FROM expenses
            WHERE id = ?
        """, (cursor.lastrowid,)).fetchone()

        return jsonify({
            "message": "Expense added successfully",
            "expense": dict(new_expense)
        }), 201

    finally:
        connection.close()



# 10. DELETE EXPENSE


@app.route("/api/expenses/<int:expense_id>", methods=["DELETE"])
def delete_expense(expense_id):

    if "user_id" not in session:

        return jsonify({
            "message": "Please log in first"
        }), 401

    connection = get_db_connection()

    try:

        cursor = connection.execute("""
            DELETE FROM expenses
            WHERE id = ?
            AND user_id = ?
        """, (
            expense_id,
            session["user_id"]
        ))

        connection.commit()

        if cursor.rowcount == 0:

            return jsonify({
                "message": "Expense not found"
            }), 404

        return jsonify({
            "message": "Expense deleted successfully"
        }), 200

    finally:
        connection.close()



# GENERAL EXPENSE SUMMARY


@app.route("/api/expenses/summary", methods=["GET"])
def expense_summary():

    if "user_id" not in session:

        return jsonify({
            "message": "Please log in first"
        }), 401

    connection = get_db_connection()

    try:

        summary = connection.execute("""
            SELECT
                COUNT(*) AS expense_count,
                COALESCE(SUM(amount), 0) AS total_expenses

            FROM expenses
            WHERE user_id = ?
        """, (
            session["user_id"],
        )).fetchone()

        category_rows = connection.execute("""
            SELECT
                category,
                SUM(amount) AS total

            FROM expenses
            WHERE user_id = ?

            GROUP BY category
        """, (
            session["user_id"],
        )).fetchall()

        category_totals = {
            row["category"]: row["total"]
            for row in category_rows
        }

        return jsonify({
            "total_expenses": summary["total_expenses"],
            "expense_count": summary["expense_count"],
            "category_totals": category_totals
        }), 200

    finally:
        connection.close()


# UPDATE EXPENSES

@app.route("/api/expenses/<int:expense_id>", methods=["PUT"])
def update_expense(expense_id):

    if "user_id" not in session:
        return jsonify({
            "message": "Please log in first"
        }), 401

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "message": "No data received"
        }), 400

    description = data.get("description")
    category = data.get("category")

    # VALIDATE DESCRIPTION

    if not isinstance(description, str) or not description.strip():
        return jsonify({
            "message": "Description is required"
        }), 400

    description = description.strip()

    if len(description) > 60:
        return jsonify({
            "message": "Description cannot exceed 60 characters"
        }), 400

    # VALIDATE CATEGORY

    if not isinstance(category, str) or category not in allowed_categories:
        return jsonify({
            "message": "Invalid category"
        }), 400

    # VALIDATE AMOUNT

    try:
        amount = float(data.get("amount"))
    except (ValueError, TypeError):
        return jsonify({
            "message": "Amount must be numeric"
        }), 400

    if not math.isfinite(amount) or amount <= 0:
        return jsonify({
            "message": "Amount must be greater than zero"
        }), 400

    # CONNECT TO DATABASE

    connection = get_db_connection()

    try:
        cursor = connection.execute("""
            UPDATE expenses
            SET description = ?,
                amount = ?,
                category = ?
            WHERE id = ?
            AND user_id = ?
        """, (
            description,
            amount,
            category,
            expense_id,
            session["user_id"]
        ))

        connection.commit()

        if cursor.rowcount == 0:
            return jsonify({
                "message": "Expense not found"
            }), 404

        return jsonify({
            "message": "Expense updated successfully"
        }), 200

    finally:
        connection.close()


# 12. MONTHLY EXPENSE ANALYTICS


@app.route("/api/expenses/monthly-summary", methods=["GET"])
def monthly_expense_summary():

    if "user_id" not in session:

        return jsonify({
            "message": "Please log in first"
        }), 401

    selected_month = request.args.get("month", "")

    # VALIDATE MONTH

    try:

        month_date = datetime.strptime(
            selected_month,
            "%Y-%m"
        )

        if month_date.strftime("%Y-%m") != selected_month:
            raise ValueError

    except ValueError:

        return jsonify({
            "message": "Please provide a valid month (YYYY-MM)"
        }), 400

    connection = get_db_connection()

    try:

        monthly_expenses = connection.execute("""
            SELECT * FROM expenses

            WHERE user_id = ?
            AND substr(date, 1, 7) = ?

            ORDER BY date ASC
        """, (
            session["user_id"],
            selected_month
        )).fetchall()

        monthly_expenses = [
            dict(expense)
            for expense in monthly_expenses
        ]

        # MONTHLY TOTAL

        total = sum(
            expense["amount"]
            for expense in monthly_expenses
        )

        # EXPENSE COUNT

        count = len(monthly_expenses)

        # MONTHLY AVERAGE

        average = total / count if count > 0 else 0

        # CATEGORY TOTALS

        category_totals = {}

        for expense in monthly_expenses:

            category = expense["category"]

            category_totals[category] = (
                category_totals.get(category, 0)
                + expense["amount"]
            )

        # DAILY SPENDING

        days_in_month = calendar.monthrange(
            month_date.year,
            month_date.month
        )[1]

        daily_totals = {
            day: 0
            for day in range(1, days_in_month + 1)
        }

        for expense in monthly_expenses:

            expense_date = datetime.strptime(
                expense["date"],
                "%Y-%m-%d"
            )

            daily_totals[expense_date.day] += expense["amount"]

        return jsonify({

            "month": selected_month,

            "total_spending": total,

            "expense_count": count,

            "average_expense": average,

            "category_totals": category_totals,

            "daily_totals": [
                {
                    "day": day,
                    "total": amount
                }
                for day, amount in daily_totals.items()
            ]

        }), 200

    finally:
        connection.close()


# ==========================================
# 13. RUN FLASK APPLICATION
# ==========================================

if __name__ == "__main__":

    app.run(debug=True)
