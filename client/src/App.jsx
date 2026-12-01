
import { useEffect, useState } from "react";
import {
  BrowserRouter, Routes, Route, Link,
  Navigate, useNavigate, useParams
} from "react-router-dom";
import { Plane, LogOut, ArrowRight } from "lucide-react";
import api from "./api/axios";

const airports = ["BLR", "DEL", "BOM", "HYD", "MAA"];

function getError(error) {
  console.error("API ERROR:", error);

  if (error.response) {
    return `HTTP ${error.response.status}: ${
      error.response.data?.message || "Request failed"
    }`;
  }

  return error.message;
}


function formatFlightTime(value) {
  if (!value) return "Time unavailable";

  const normalized = value.replace(" ", "T");

  // Interpret database DATETIME as Indian local time
  const date = new Date(`${normalized}+05:30`);

  if (Number.isNaN(date.getTime())) {
    return "Invalid date";
  }

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(date);
}


function Navbar() {
  const navigate = useNavigate();
  const loggedIn = !!localStorage.getItem("token");

  function logout() {
    localStorage.removeItem("token");
    navigate("/login");
  }

  return (
    <nav className="bg-white shadow-sm px-8 py-4 flex justify-between items-center">
      <Link to="/" className="flex items-center gap-2 text-xl font-bold text-blue-700">
        <Plane /> SkyBook
      </Link>

      <div className="flex items-center gap-5">
        <Link to="/" className="hover:text-blue-600">Flights</Link>
        {loggedIn ? (
          <>
            <Link to="/bookings">My Bookings</Link>
            <button onClick={logout} className="flex items-center gap-1 text-red-600">
              <LogOut size={17} /> Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Login</Link>
            <Link to="/register" className="text-blue-600">Register</Link>
          </>
        )}
      </div>
    </nav>
  );
}

function AuthPage({ register = false }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "", email: "", password: ""
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (register) {
        await api.post("/auth/register", form);
        navigate("/login");
      } else {
        const { data } = await api.post("/auth/login", {
          email: form.email,
          password: form.password
        });
        localStorage.setItem("token", data.token);
        navigate("/");
      }
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-16 bg-white p-8 rounded-2xl shadow">
      <h1 className="text-3xl font-bold mb-6">
        {register ? "Create Account" : "Welcome Back"}
      </h1>

      <form onSubmit={submit} className="space-y-4">
        {register && (
          <input
            className="w-full border rounded-lg p-3"
            placeholder="Full name"
            required
            value={form.name}
            onChange={e => setForm({ ...form, name: e.target.value })}
          />
        )}

        <input
          type="email"
          className="w-full border rounded-lg p-3"
          placeholder="Email address"
          required
          value={form.email}
          onChange={e => setForm({ ...form, email: e.target.value })}
        />

        <input
          type="password"
          className="w-full border rounded-lg p-3"
          placeholder="Password"
          required
          minLength={register ? 8 : 1}
          value={form.password}
          onChange={e => setForm({ ...form, password: e.target.value })}
        />

        {error && <p className="text-red-600">{error}</p>}

        <button disabled={loading}
          className="w-full bg-blue-600 text-white p-3 rounded-lg disabled:opacity-50">
          {loading ? "Please wait..." : register ? "Register" : "Login"}
        </button>
      </form>

      <p className="mt-5 text-center text-gray-600">
        {register ? "Already have an account?" : "New user?"}{" "}
        <Link className="text-blue-600" to={register ? "/login" : "/register"}>
          {register ? "Login" : "Register"}
        </Link>
      </p>
    </div>
  );
}

function FlightSearch() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({
    from: "BLR", to: "DEL", date: ""
  });
  const [flights, setFlights] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function search(e) {
    if (e) e.preventDefault();
    setError("");
    setLoading(true);

    try {
          const { data } = await api.get("/flights", {
            params: {
              from: filters.from,
              to: filters.to,
              ...(filters.date ? { date: filters.date } : {})
            }
          });

      setFlights(data.data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }

useEffect(() => {
  api.get("/flights", {
    params: {
      from: "BLR",
      to: "DEL"
    }
  })
    .then(res => setFlights(res.data.data))
    .catch(err => setError(getError(err)));
}, []);

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="py-12 text-center">
        <h1 className="text-4xl font-bold text-slate-900">
          Find Your Next Flight
        </h1>
        <p className="text-gray-500 mt-3">
          Search flights and reserve your preferred seats.
        </p>
      </div>

      <form onSubmit={search}
        className="bg-white shadow rounded-2xl p-6 grid md:grid-cols-4 gap-4">
        <select value={filters.from}
          onChange={e => setFilters({ ...filters, from: e.target.value })}
          className="border rounded-lg p-3">
          {airports.map(a => <option key={a}>{a}</option>)}
        </select>

        <select value={filters.to}
          onChange={e => setFilters({ ...filters, to: e.target.value })}
          className="border rounded-lg p-3">
          {airports.map(a => <option key={a}>{a}</option>)}
        </select>

        <input type="date"
          className="border rounded-lg p-3"
          value={filters.date}
          onChange={e => setFilters({ ...filters, date: e.target.value })}
        />

        <button disabled={loading}
          className="bg-blue-600 text-white rounded-lg p-3">
          {loading ? "Searching..." : "Search Flights"}
        </button>
      </form>

      {error && <p className="text-red-600 mt-5">{error}</p>}

      <div className="mt-8 space-y-4">
        {flights.map(flight => (
          <div key={flight.id}
            className="bg-white p-6 rounded-xl shadow flex justify-between items-center gap-4">
            <div>
              <p className="text-gray-500">{flight.flight_no}</p>
              <h2 className="text-xl font-bold">
                {flight.origin_code} → {flight.dest_code}
              </h2>
              
                <div className="text-gray-500 text-sm mt-2 space-y-1">
                  <p>
                    Departure: {formatFlightTime(flight.departure_time)}
                  </p>
                  <p>
                    Arrival: {formatFlightTime(flight.arrival_time)}
                  </p>
                </div>

            </div>

            <div className="text-right">
              <p className="text-xl font-bold">₹{Number(flight.price).toLocaleString("en-IN")}</p>
              <button
                onClick={() => navigate(`/flights/${flight.id}/seats`)}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg mt-2">
                Select Seats
              </button>
            </div>
          </div>
        ))}

        {!loading && !error && flights.length === 0 && (
          <p className="text-center text-gray-500">
            No flights found.
          </p>
        )}
      </div>
    </div>
  );
}

function SeatSelection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function loadSeats() {
    try {
      const res = await api.get(`/flights/${id}/seats`);
      setData(res.data);
      setSelected([]);
      setError("");
    } catch (err) {
      setError(getError(err));
    }
  }

  useEffect(() => {
    loadSeats();
  }, [id]);

  function toggleSeat(seatId) {
    setSelected(prev =>
      prev.includes(seatId)
        ? prev.filter(x => x !== seatId)
        : prev.length < 6 ? [...prev, seatId] : prev
    );
  }

  async function book() {
    if (!localStorage.getItem("token")) {
      navigate("/login");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await api.post("/bookings", {
        flightId: Number(id),
        seatIds: selected
      });
      navigate("/bookings");
    } catch (err) {
      setError(getError(err));
      await loadSeats().catch(() => {});
      setError(getError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-3xl font-bold my-8">Choose Your Seats</h1>

      {data && (
        <div className="bg-white p-8 rounded-2xl shadow">
          <h2 className="text-xl font-semibold mb-2">
            Flight {data.flight.flight_no}
          </h2>
          <p className="text-gray-500 mb-6">
            {data.availableSeats} of {data.totalSeats} seats available
          </p>

          <div className="grid grid-cols-6 gap-3 max-w-sm mx-auto">
            {data.seats.map(seat => {
              const booked = seat.status === "BOOKED";
              const active = selected.includes(seat.id);

              return (
                <button key={seat.id}
                  disabled={booked}
                  onClick={() => toggleSeat(seat.id)}
                  className={`p-3 rounded-lg text-sm font-semibold
                    ${booked ? "bg-gray-300 text-gray-500 cursor-not-allowed" :
                      active ? "bg-blue-600 text-white" :
                        "bg-green-100 text-green-800 hover:bg-green-200"}`}>
                  {seat.seat_no}
                </button>
              );
            })}
          </div>

          <p className="text-center mt-6 text-sm text-gray-500">
            Green = Available | Blue = Selected | Gray = Booked
          </p>

          {error && <p className="text-red-600 mt-4">{error}</p>}

          <button onClick={book}
            disabled={selected.length === 0 || loading}
            className="w-full mt-8 bg-blue-600 text-white p-3 rounded-lg disabled:opacity-50">
            {loading ? "Booking..." : `Book ${selected.length} Seat(s)`}
          </button>
        </div>
      )}

      {!data && error && <p className="text-red-600">{error}</p>}
    </div>
  );
}

function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  async function loadBookings() {
    try {
      const { data } = await api.get("/bookings/me");
      setBookings(data.bookings);
    } catch (err) {
      setError(getError(err));
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function updateBooking(id, action) {
    setBusyId(id);
    setError("");

    try {
      await api.patch(`/bookings/${id}/${action}`);
      await loadBookings();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-3xl font-bold my-8">My Bookings</h1>
      {error && <p className="text-red-600 mb-4">{error}</p>}

      {bookings.length === 0 && (
        <p className="text-gray-500">No bookings found.</p>
      )}

      <div className="space-y-4">
        {bookings.map(booking => (
          <div key={booking.bookingId}
            className="bg-white p-6 rounded-xl shadow">
            <div className="flex justify-between items-center">
              <h2 className="text-xl font-bold">
                {booking.flight.from} → {booking.flight.to}
              </h2>
              <span className="text-blue-600 font-semibold">
                {booking.status}
              </span>
            </div>

            <p className="text-gray-500 mt-2">
              Flight: {booking.flight.flightNo}
            </p>
            <p>Seats: {booking.seats.join(", ")}</p>
            <p>Booking ID: #{booking.bookingId}</p>

            {booking.status !== "CANCELLED" && (
              <div className="flex gap-3 mt-5">
                {booking.status === "PENDING" && (
                  <button
                    disabled={busyId !== null}
                    onClick={() => updateBooking(booking.bookingId, "confirm")}
                    className="bg-green-600 text-white px-4 py-2 rounded-lg">
                    Confirm
                  </button>
                )}

                <button
                  disabled={busyId !== null}
                  onClick={() => updateBooking(booking.bookingId, "cancel")}
                  className="bg-red-600 text-white px-4 py-2 rounded-lg">
                  Cancel Booking
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Protected({ children }) {
  return localStorage.getItem("token")
    ? children
    : <Navigate to="/login" replace />;
}

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-100">
        <Navbar />
        <Routes>
          <Route path="/" element={<FlightSearch />} />
          <Route path="/login" element={<AuthPage />} />
          <Route path="/register" element={<AuthPage register />} />
          <Route path="/flights/:id/seats" element={<SeatSelection />} />
          <Route path="/bookings" element={
            <Protected><MyBookings /></Protected>
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
