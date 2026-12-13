import bcrypt


def hash_password(password: str) -> str:
    # bcrypt сам добавляет соль. SHA-256 и MD5 методичка не принимает.
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def password_ok(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False
