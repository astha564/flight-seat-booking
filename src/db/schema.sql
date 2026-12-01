
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE airports (
    code CHAR(3) PRIMARY KEY,
    city VARCHAR(100) NOT NULL,
    name VARCHAR(150) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE flights (
    id INT AUTO_INCREMENT PRIMARY KEY,
    flight_no VARCHAR(20) NOT NULL,
    origin_code CHAR(3) NOT NULL,
    dest_code CHAR(3) NOT NULL,
    departure_time DATETIME NOT NULL,
    arrival_time DATETIME NOT NULL,
    price DECIMAL(10,2) NOT NULL,

    FOREIGN KEY (origin_code)
        REFERENCES airports(code),

    FOREIGN KEY (dest_code)
        REFERENCES airports(code),

    INDEX idx_flight_search (
        origin_code,
        dest_code,
        departure_time
    ),

    CHECK (origin_code <> dest_code),
    CHECK (arrival_time > departure_time),
    CHECK (price >= 0)
) ENGINE=InnoDB;

CREATE TABLE seats (
    id INT AUTO_INCREMENT PRIMARY KEY,
    flight_id INT NOT NULL,
    seat_no VARCHAR(5) NOT NULL,
    status ENUM('AVAILABLE', 'BOOKED')
        NOT NULL DEFAULT 'AVAILABLE',

    FOREIGN KEY (flight_id)
        REFERENCES flights(id),

    UNIQUE (flight_id, seat_no),
    UNIQUE (flight_id, id)
) ENGINE=InnoDB;

CREATE TABLE bookings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    flight_id INT NOT NULL,
    status ENUM(
        'PENDING',
        'CONFIRMED',
        'CANCELLED'
    ) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id),

    FOREIGN KEY (flight_id)
        REFERENCES flights(id),

    UNIQUE (id, flight_id)
) ENGINE=InnoDB;

CREATE TABLE booking_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    flight_id INT NOT NULL,
    seat_id INT NOT NULL,

    FOREIGN KEY (booking_id, flight_id)
        REFERENCES bookings(id, flight_id),

    FOREIGN KEY (flight_id, seat_id)
        REFERENCES seats(flight_id, id),

    UNIQUE (booking_id, seat_id)
) ENGINE=InnoDB;
