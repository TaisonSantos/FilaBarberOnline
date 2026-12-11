import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  Clock3,
  Copy,
  GripVertical,
  MessageCircle,
  Phone,
  Radio,
  Scissors,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { isSupabaseConfigured } from "./lib/supabase";
import { useAuth } from "./auth/AuthProvider";
import {
  addWalkIn,
  createPixOrder,
  fetchActiveServices,
  fetchAdminControls,
  fetchAdminPayments,
  fetchAdminQueue,
  fetchAdminWeeklyDashboard,
  fetchPixStatus,
  fetchPublicBusinessHours,
  fetchPublicOnlineEntryFee,
  fetchPublicOnlineEntryMode,
  fetchPublicOnlineEntriesEnabled,
  fetchPublicQueue,
  finishCurrentService,
  removeQueueEntry,
  reorderWaitingQueue,
  saveAdminControls,
  saveOnlineEntryFee,
  saveOnlineEntryMode,
  saveOnlineEntriesEnabled,
  subscribeToPublicQueue,
} from "./lib/barberApi";

const services = [
  { name: "Cabelo + barba + sobrancelha", duration: 35 },
  { name: "Cabelo + barba", duration: 30 },
  { name: "Cabelo", duration: 25 },
  { name: "Pezinho", duration: 15 },
];
const businessDays = [
  {
    day_of_week: 1,
    name: "Segunda-feira",
    is_open: false,
    opens_at: null,
    closes_at: null,
  },
  {
    day_of_week: 2,
    name: "Terça-feira",
    is_open: true,
    opens_at: "08:00",
    closes_at: "20:00",
  },
  {
    day_of_week: 3,
    name: "Quarta-feira",
    is_open: true,
    opens_at: "08:00",
    closes_at: "20:00",
  },
  {
    day_of_week: 4,
    name: "Quinta-feira",
    is_open: true,
    opens_at: "08:00",
    closes_at: "20:00",
  },
  {
    day_of_week: 5,
    name: "Sexta-feira",
    is_open: true,
    opens_at: "08:00",
    closes_at: "20:00",
  },
  {
    day_of_week: 6,
    name: "Sábado",
    is_open: true,
    opens_at: "08:00",
    closes_at: "20:00",
  },
  {
    day_of_week: 0,
    name: "Domingo",
    is_open: true,
    opens_at: "08:00",
    closes_at: "13:00",
  },
];
function getSaoPauloTimeParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const dayOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    values.weekday
  );
  return {
    dayOfWeek,
    minuteOfDay: Number(values.hour) * 60 + Number(values.minute),
  };
}
const demoQueue = [
  {
    id: 1,
    name: "João Silva",
    phone: "71999990001",
    service: services[1].name,
    duration: 30,
    source: "Presencial",
    status: "cutting",
    startedAt: Date.now() - 12 * 60 * 1000,
  },
  {
    id: 2,
    name: "Carlos Souza",
    phone: "71999990002",
    service: "Cabelo",
    duration: 25,
    source: "Presencial",
    status: "waiting",
  },
  {
    id: 3,
    name: "Marcos Santos",
    phone: "71999990003",
    service: "Pezinho",
    duration: 15,
    source: "Online",
    status: "waiting",
  },
  {
    id: 4,
    name: "Rafael Lima",
    phone: "71999990004",
    service: services[0].name,
    duration: 35,
    source: "Online",
    status: "waiting",
  },
];
const createDemoHistory = () => {
  const names = [
    "Pedro Oliveira",
    "Bruno Santos",
    "Lucas Ferreira",
    "Mateus Costa",
    "Gabriel Almeida",
    "Thiago Santos",
    "André Lima",
    "Felipe Rocha",
    "Rafael Souza",
    "Caio Martins",
    "Diego Ribeiro",
    "Vinícius Araújo",
    "João Mendes",
    "Marcos Carvalho",
    "Eduardo Nunes",
    "Renan Barros",
    "Paulo Henrique",
    "Igor Cardoso",
    "Leandro Teixeira",
    "Samuel Batista",
  ];
  return Array.from({ length: 100 }, (_, index) => {
    const completedAt = new Date();
    completedAt.setDate(completedAt.getDate() - ((index * 11) % 120));
    completedAt.setHours(8 + (index % 11), (index * 17) % 60, 0, 0);
    const service = services[index % services.length];
    return {
      id: `demo-history-${index + 1}`,
      name: names[index % names.length],
      service: service.name,
      date: completedAt.toLocaleString("pt-BR"),
      createdAt: completedAt.getTime(),
      amountCents: 1000 + ((index * 197) % 2001),
    };
  });
};
const demoHistory = createDemoHistory();
const QueueContext = createContext(null);
const useQueue = () => useContext(QueueContext);
const formatTime = (time) =>
  new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(time));
const formatElapsed = (startedAt, now = Date.now()) => {
  const start = new Date(startedAt).getTime();
  if (!Number.isFinite(start)) return "00:00";
  const elapsed = Math.max(0, Math.floor((now - start) / 1000));
  const seconds = String(elapsed % 60).padStart(2, "0");
  const totalMinutes = Math.floor(elapsed / 60);
  if (totalMinutes < 60)
    return `${String(totalMinutes).padStart(2, "0")}:${seconds}`;
  const hours = Math.floor(totalMinutes / 60);
  return `${hours}:${String(totalMinutes % 60).padStart(2, "0")}:${seconds}`;
};
function getWaitMinutes(queue, index, now = Date.now()) {
  if (index === 0) return 0;
  const active = queue[0];
  const activeElapsed = active?.startedAt
    ? Math.floor((now - active.startedAt) / 60000)
    : 0;
  const activeRemaining = active
    ? Math.max(0, active.duration - activeElapsed)
    : 0;
  const waitingBefore = queue
    .slice(1, index)
    .reduce((sum, person) => sum + person.duration, 0);
  return activeRemaining + waitingBefore;
}
function getAdminWaitMinutes(queue, waitingIndex, now = Date.now()) {
  const active = queue.find((entry) => entry.status === "serving");
  const activeRemaining = active
    ? active.remaining_minutes_override != null
      ? Math.max(0, Number(active.remaining_minutes_override))
      : Math.max(
          0,
          Number(active.service_duration_minutes_snapshot || 0) -
            (active.started_at
              ? Math.floor((now - new Date(active.started_at).getTime()) / 60000)
              : 0)
        )
    : 0;
  const waitingBefore = queue
    .filter((entry) => entry.status === "waiting")
    .slice(0, waitingIndex)
    .reduce(
      (sum, entry) => sum + Number(entry.service_duration_minutes_snapshot || 0),
      0
    );
  return Math.ceil(activeRemaining + waitingBefore);
}
function buildWhatsAppUrl(phone, message) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("55") ? digits : `55${digits}`;
  if (!/^55\d{10,11}$/.test(international)) return null;
  return `https://wa.me/${international}?text=${encodeURIComponent(message)}`;
}
const formatWait = (minutes) => {
  if (minutes <= 0) return "Sua vez";
  if (minutes < 60) return `~ ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `~ ${hours}h${
    remainingMinutes ? String(remainingMinutes).padStart(2, "0") : ""
  }`;
};
const formatMoney = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const onlineQueueTermsVersion = "queue-presence-v1-2026-11-19";
const onlineArrivalAlertKey = "scbarber-online-arrival-alert-v1";
let onlineArrivalAudioContext = null;
const readOnlineArrivalAlertPreference = () => {
  try {
    return window.localStorage.getItem(onlineArrivalAlertKey) === "true";
  } catch {
    return false;
  }
};
async function playOnlineArrivalTone() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    const audioContext =
      onlineArrivalAudioContext ?? new AudioContextClass();
    onlineArrivalAudioContext = audioContext;
    if (audioContext.state === "suspended") await audioContext.resume();
    [880, 1174].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const startAt = audioContext.currentTime + index * 0.18;
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.16, startAt + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.32);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + 0.34);
    });
  } catch {
    // The visual notification still identifies the entry if sound is blocked.
  }
}
const normalizeSearch = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
const onlineEntryProfileKey = "scbarber-last-online-entry-v1";
const lastQueueEntryKey = "fila:lastQueueEntryId";
const queueEntryIdsKey = "fila:queueEntryIds";
function readSavedQueueEntryIds() {
  if (typeof window === "undefined") return [];
  const savedIds = [];
  try {
    const parsedIds = JSON.parse(
      window.localStorage.getItem(queueEntryIdsKey) ?? "[]"
    );
    if (Array.isArray(parsedIds)) {
      savedIds.push(...parsedIds.filter((id) => id != null).map(String));
    }
  } catch {}
  try {
    const previousId = window.localStorage.getItem(lastQueueEntryKey);
    if (previousId) savedIds.push(previousId);
  } catch {}
  try {
    const previousSessionId = window.sessionStorage.getItem(lastQueueEntryKey);
    if (previousSessionId) savedIds.push(previousSessionId);
  } catch {}
  return [...new Set(savedIds)];
}
function rememberQueueEntryId(queueEntryId) {
  if (typeof window === "undefined" || queueEntryId == null) return;
  const id = String(queueEntryId);
  const savedIds = [...new Set([...readSavedQueueEntryIds(), id])];
  try {
    window.localStorage.setItem(queueEntryIdsKey, JSON.stringify(savedIds));
  } catch {}
  try {
    window.localStorage.setItem(lastQueueEntryKey, id);
  } catch {}
  try {
    window.sessionStorage.setItem(lastQueueEntryKey, id);
  } catch {}
}
const readLastOnlineEntry = () => {
  try {
    if (typeof window === "undefined") return null;
    const profile = JSON.parse(
      window.localStorage.getItem(onlineEntryProfileKey) ?? "null"
    );
    if (!profile || typeof profile !== "object") return null;
    return {
      name: typeof profile.name === "string" ? profile.name : "",
      phone: typeof profile.phone === "string" ? profile.phone : "",
      email: typeof profile.email === "string" ? profile.email : "",
    };
  } catch {
    return null;
  }
};
const toDateInputValue = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;
const monthStartValue = () => {
  const today = new Date();
  return toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
};

function Header() {
  const location = useLocation();
  const isOwnerArea = location.pathname.startsWith("/admin");
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <span className="brand-icon">
          <Scissors size={17} />
        </span>
        <span>
          SC <em>BARBER</em>
        </span>
      </Link>
      {!isOwnerArea && (
        <nav>
          <NavLink to="/fila">Fila</NavLink>
          <NavLink to="/entrar-na-fila">Entrar na fila</NavLink>
        </nav>
      )}
    </header>
  );
}

function AdminSubnav({ demo = false }) {
  const queuePath = demo ? "/demo/admin" : "/admin";
  const historyPath = demo ? "/demo/historico" : "/admin/historico";
  return (
    <nav className="admin-subnav" aria-label="Navegação do proprietário">
      <NavLink to={queuePath} end>
        Fila de hoje
      </NavLink>
      {!demo && <NavLink to="/admin/adicionar">Adicionar à fila</NavLink>}
      {!demo && <NavLink to="/admin/dashboard">Dashboard</NavLink>}
      {!demo && <NavLink to="/admin/controle">Controle</NavLink>}
      <NavLink to={historyPath}>Histórico</NavLink>
    </nav>
  );
}

const weekDayNames = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
function getCurrentBusinessWeek() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date()).map(({ type, value }) => [type, value])
  );
  const todayUtc = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)));
  const monday = new Date(todayUtc);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const dateString = (date) => date.toISOString().slice(0, 10);
  const sundayExclusive = new Date(monday);
  sundayExclusive.setUTCDate(sundayExclusive.getUTCDate() + 7);
  return {
    start: `${dateString(monday)}T00:00:00-03:00`,
    end: `${dateString(sundayExclusive)}T00:00:00-03:00`,
    label: `${monday.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })} – ${new Date(sundayExclusive.getTime() - 86400000).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}`,
  };
}

function WeeklyDashboard({ email, onSignOut, signOutError }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const week = getCurrentBusinessWeek();
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [result, savedHours] = await Promise.all([
          fetchAdminWeeklyDashboard(week),
          fetchPublicBusinessHours(),
        ]);
        if (active) {
          const completed = Array(7).fill(0);
          const dailyEntries = Array(7).fill(0);
          const sources = { online: 0, in_person: 0 };
          const hours = savedHours.length ? savedHours : businessDays;
          const openDays = hours.filter((day) => day.is_open && day.opens_at && day.closes_at);
          const firstHour = openDays.length
            ? Math.min(...openDays.map((day) => Number(day.opens_at.slice(0, 2))))
            : 0;
          const lastHour = openDays.length
            ? Math.max(...openDays.map((day) => Math.ceil((Number(day.closes_at.slice(0, 2)) * 60 + Number(day.closes_at.slice(3, 5))) / 60) - 1))
            : -1;
          const hourly = Array.from({ length: Math.max(0, lastHour - firstHour + 1) }, () => 0);
          const revenueCents = result.paidPayments.reduce(
            (sum, payment) => sum + Number(payment.amount_cents || 0),
            0
          );
          result.completed.forEach((entry) => {
            const date = new Date(entry.completed_at);
            const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short" }).format(date);
            const index = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday);
            if (index >= 0) completed[index] += 1;
          });
          result.entries.forEach((entry) => {
            if (entry.entry_type === "online") sources.online += 1;
            else if (entry.entry_type === "in_person") sources.in_person += 1;
            const date = new Date(entry.created_at);
            const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
              timeZone: "America/Sao_Paulo",
              weekday: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            }).formatToParts(date).map(({ type, value }) => [type, value]));
            const dayIndex = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday);
            const dayOfWeek = dayIndex === 6 ? 0 : dayIndex + 1;
            const schedule = hours.find((day) => Number(day.day_of_week) === dayOfWeek);
            const minuteOfDay = Number(parts.hour) * 60 + Number(parts.minute);
            const opensAt = schedule?.opens_at ? Number(schedule.opens_at.slice(0, 2)) * 60 + Number(schedule.opens_at.slice(3, 5)) : null;
            const closesAt = schedule?.closes_at ? Number(schedule.closes_at.slice(0, 2)) * 60 + Number(schedule.closes_at.slice(3, 5)) : null;
            if (schedule?.is_open && opensAt !== null && closesAt !== null && minuteOfDay >= opensAt && minuteOfDay < closesAt) {
              if (dayIndex >= 0) dailyEntries[dayIndex] += 1;
              const hourIndex = Number(parts.hour) - firstHour;
              if (hourly[hourIndex] !== undefined) hourly[hourIndex] += 1;
            }
          });
          setStats({ completed, dailyEntries, sources, revenueCents, hourly, firstHour });
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Não foi possível carregar o dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(interval); };
  }, [week.start, week.end]);
  const completedTotal = stats?.completed.reduce((sum, count) => sum + count, 0) ?? 0;
  const entryTotal = stats ? stats.sources.online + stats.sources.in_person : 0;
  const revenueCents = stats?.revenueCents ?? 0;
  const netRevenueCents = Math.round(revenueCents * 0.99);
  const maxDaily = Math.max(1, ...(stats?.completed ?? []));
  const maxHourly = Math.max(1, ...(stats?.hourly ?? []));
  const maxDailyEntries = Math.max(0, ...(stats?.dailyEntries ?? []));
  const busiestDays = maxDailyEntries
    ? weekDayNames.filter((_, index) => stats?.dailyEntries[index] === maxDailyEntries).join(" · ")
    : "Sem movimento";
  const maxHourlyEntries = Math.max(0, ...(stats?.hourly ?? []));
  const busiestHours = maxHourlyEntries
    ? stats.hourly.map((count, index) => count === maxHourlyEntries ? `${String(stats.firstHour + index).padStart(2, "0")}h` : null).filter(Boolean).join(" · ")
    : "Sem movimento";
  return (
    <main className="page weekly-dashboard-page">
      <AdminSubnav />
      <div className="admin-heading">
        <div><span className="overline">ÁREA DO PROPRIETÁRIO · {email}</span><h1>Dashboard semanal</h1><p>Semana de {week.label} · horário de Brasília</p></div>
        <button type="button" className="secondary-button signout-button" onClick={onSignOut}>Sair</button>
      </div>
      {error && <div className="auth-error form-message">{error}</div>}
      <section className="panel weekly-revenue-panel" aria-label="Arrecadação semanal">
        <span className="overline">ARRECADAÇÃO NA FILA</span>
        <div className="weekly-revenue-values">
          <div className="weekly-revenue-value">
            <span>Total arrecadado</span>
            <strong>{loading ? "…" : formatMoney(revenueCents)}</strong>
            <small>Pix de entrada confirmados nesta semana</small>
          </div>
          <div className="weekly-revenue-value is-net">
            <span>Estimativa após taxa</span>
            <strong>{loading ? "…" : formatMoney(netRevenueCents)}</strong>
            <small>Após estimativa de 1% da taxa do Mercado Pago</small>
          </div>
        </div>
      </section>
      <section className="weekly-peak-grid" aria-label="Picos de movimento na semana">
        <div className="panel weekly-peak-card is-day">
          <span className="overline">DIA COM MAIS ENTRADAS</span>
          <strong>{loading ? "…" : busiestDays}</strong>
          <small>{loading ? "" : `${maxDailyEntries} ${maxDailyEntries === 1 ? "pessoa entrou" : "pessoas entraram"} na fila`}</small>
        </div>
        <div className="panel weekly-peak-card is-hour">
          <span className="overline">HORÁRIO DE PICO</span>
          <strong>{loading ? "…" : busiestHours}</strong>
          <small>{loading ? "" : `${maxHourlyEntries} ${maxHourlyEntries === 1 ? "entrada" : "entradas"} na hora de maior movimento`}</small>
        </div>
      </section>
      <div className="weekly-dashboard-grid">
        <section className="panel weekly-chart-panel">
          <div className="weekly-panel-heading"><div><span className="overline">ATENDIMENTOS</span><h2>Clientes atendidos por dia</h2></div><strong className="weekly-total">{loading ? "…" : completedTotal}<small>na semana</small></strong></div>
          <div className="weekly-bars" role="img" aria-label={`Atendimentos concluídos de segunda a domingo: ${weekDayNames.map((day, index) => `${day} ${stats?.completed[index] ?? 0}`).join(", ")}`}>
            {weekDayNames.map((day, index) => {
              const count = stats?.completed[index] ?? 0;
              return <div className="weekly-bar-column" key={day}><span className="weekly-bar-value">{loading ? "" : count}</span><div className="weekly-bar-track"><div className="weekly-bar-fill" style={{ height: `${count ? Math.max(7, (count / maxDaily) * 100) : 0}%` }} /></div><span className="weekly-bar-day">{day}</span></div>;
            })}
          </div>
          <p className="weekly-chart-note">Contabiliza atendimentos concluídos em cada dia.</p>
        </section>
        <section className="panel weekly-chart-panel">
          <div className="weekly-panel-heading"><div><span className="overline">ORIGEM DAS ENTRADAS</span><h2>Como os clientes entraram</h2></div><strong className="weekly-total">{loading ? "…" : entryTotal}<small>na semana</small></strong></div>
          <div className="weekly-source-list">
            {[{ key: "online", label: "Online", className: "online" }, { key: "in_person", label: "Presencial", className: "in-person" }].map((source) => {
              const count = stats?.sources[source.key] ?? 0;
              const percent = entryTotal ? Math.round((count / entryTotal) * 100) : 0;
              return <div className="weekly-source-row" key={source.key}><div className="weekly-source-label"><strong>{source.label}</strong><span>{loading ? "…" : `${count} ${count === 1 ? "pessoa" : "pessoas"}`}<small>{loading ? "" : ` · ${percent}%`}</small></span></div><div className="weekly-source-track"><div className={`weekly-source-fill is-${source.className}`} style={{ width: `${percent}%` }} /></div></div>;
            })}
          </div>
          <p className="weekly-chart-note">Novas entradas registradas nesta semana.</p>
        </section>
      </div>
      <section className="panel weekly-chart-panel hourly-chart-panel">
        <div className="weekly-panel-heading"><div><span className="overline">MOVIMENTO NA FILA</span><h2>Entradas por hora na semana</h2></div><strong className="weekly-total">{loading ? "…" : stats?.hourly.reduce((sum, count) => sum + count, 0) ?? 0}<small>no expediente</small></strong></div>
        {stats?.hourly.length ? (
          <div className="hourly-chart-scroll">
            <div className="hourly-bars" style={{ gridTemplateColumns: `repeat(${stats.hourly.length}, minmax(36px, 1fr))`, minWidth: `max(100%, ${stats.hourly.length * 36}px)` }} role="img" aria-label={`Entradas na fila por hora durante a semana: ${stats.hourly.map((count, index) => `${stats.firstHour + index} horas, ${count} pessoas`).join(", ")}`}>
              {stats.hourly.map((count, index) => <div className="weekly-bar-column hourly-bar-column" key={stats.firstHour + index}><span className="weekly-bar-value">{loading ? "" : count}</span><div className="weekly-bar-track"><div className="weekly-bar-fill" style={{ height: `${count ? Math.max(7, (count / maxHourly) * 100) : 0}%` }} /></div><span className="weekly-bar-day">{String(stats.firstHour + index).padStart(2, "0")}h</span></div>)}
            </div>
          </div>
        ) : <p className="empty-list">Nenhum horário de atendimento configurado.</p>}
        <p className="weekly-chart-note">Total de pessoas que entraram na fila em cada hora, somado de segunda a domingo e considerando o expediente de cada dia.</p>
      </section>
      {signOutError && <p className="auth-error">{signOutError}</p>}
    </main>
  );
}

function BarberHero() {
  const [hours, setHours] = useState(businessDays);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let active = true;
    fetchPublicBusinessHours()
      .then((savedHours) => {
        if (active && savedHours.length)
          setHours(
            businessDays.map((defaultDay) => ({
              ...defaultDay,
              ...(savedHours.find(
                (day) => Number(day.day_of_week) === defaultDay.day_of_week
              ) ?? {}),
            }))
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const today = clock.getDay();
  const minuteOfDay = clock.getHours() * 60 + clock.getMinutes();
  return (
    <section className="barber-hero">
      <div className="hero-copy">
        <span className="hero-kicker">
          <i /> BARBEARIA · ESTILO · ATITUDE
        </span>
        <h1>
          Seu próximo
          <br />
          <em>visual começa aqui.</em>
        </h1>
        <p>
          Corte no capricho, atendimento de verdade e seu lugar na fila pelo
          celular.
        </p>
        <div className="hero-actions">
          <Link className="hero-cta" to="/fila">
            <Radio size={16} /> Acompanhar fila
          </Link>
          <Link to="/entrar-na-fila" className="hero-secondary">
            Entrar na fila <span>↗</span>
          </Link>
        </div>
      </div>
      <div className="hero-logo-stage" aria-label="Logo SC Barber">
        <div className="hero-logo-emblem">
          <span className="hero-logo-scissors">
            <Scissors size={30} />
          </span>
          <strong className="hero-logo-sc">SC</strong>
          <strong className="hero-logo-barber">BARBER</strong>
          <span className="hero-logo-rule" />
          <small>BARBEARIA · ESTILO</small>
        </div>
        <span className="hero-logo-caption">ESTILO EM CADA CORTE</span>
      </div>
      <div className="hours-card">
        <div className="hours-title">
          <Clock3 size={16} />
          <span>
            <strong>HORÁRIOS</strong>
            <small>Atendimento presencial</small>
          </span>
        </div>
        <div className="hours-grid">
          {hours.map((day) => {
            const isToday = day.day_of_week === today;
            const opens = day.opens_at
              ? Number(day.opens_at.slice(0, 2)) * 60 +
                Number(day.opens_at.slice(3, 5))
              : null;
            const closes = day.closes_at
              ? Number(day.closes_at.slice(0, 2)) * 60 +
                Number(day.closes_at.slice(3, 5))
              : null;
            const openNow =
              isToday &&
              day.is_open &&
              opens !== null &&
              closes !== null &&
              minuteOfDay >= opens &&
              minuteOfDay < closes;
            const todayStatus = openNow
              ? "Aberto agora"
              : day.is_open
              ? "Fora do horário"
              : "Fechado hoje";
            return (
              <div
                className={`hours-day ${isToday ? "is-today" : ""} ${
                  openNow ? "is-open-now" : ""
                } ${!day.is_open ? "is-closed" : ""}`}
                key={day.day_of_week}
              >
                <strong>{day.name}</strong>
                <span>
                  {day.is_open
                    ? `${day.opens_at?.slice(0, 5)} a ${day.closes_at?.slice(
                        0,
                        5
                      )}`
                    : ""}
                </span>
                {!day.is_open ? (
                  <small className="hours-live-status is-closed">
                    <i />
                    Fechado
                  </small>
                ) : isToday ? (
                  <small className="hours-live-status">
                    <i />
                    {todayStatus}
                  </small>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="hours-note">Horários cadastrados pela barbearia.</div>
      </div>
    </section>
  );
}
function LobbyPage() {
  return (
    <main className="page home-page lobby-page">
      <BarberHero />
    </main>
  );
}
function DemoLabel() {
  return <div className="demo-label">PRÉVIA VISUAL • DADOS FICTÍCIOS</div>;
}

function DemoQueuePage() {
  const { queue, notice, notifications } = useQueue();
  const active = queue.find((person) => person.status === "cutting");
  const waiting = queue.filter((person) => person.status === "waiting");
  return (
    <main className="page home-page">
      <section className="queue-section" id="fila">
        <div className="section-heading">
          <span>ACOMPANHE EM TEMPO REAL</span>
          <h2>Fila de hoje</h2>
          <p>Veja quem está cortando e quanto falta para sua vez.</p>
        </div>
        <DemoLabel />
        <section className="panel queue-panel">
          <div className="panel-heading">
            <h1>Fila da Barbearia</h1>
            <span className="live-badge">
              <Radio size={13} /> Demonstração
            </span>
          </div>
          {active ? (
            <div className="current-public">
              <span className="overline">AGORA CORTANDO</span>
              <span className="current-start">
                Começou às {formatTime(active.startedAt)}
              </span>
              <h2>{active.name}</h2>
              <p>{active.service}</p>
            </div>
          ) : (
            <div className="empty-current">
              <span className="overline">EM ATENDIMENTO</span>
              <h2>Nenhum atendimento iniciado</h2>
            </div>
          )}
          <div className="queue-list-heading">
            <h3>PRÓXIMOS DA FILA</h3>
            <span>{waiting.length} aguardando</span>
          </div>
          <div className="public-list">
            {waiting.length ? (
              waiting.map((person, index) => {
                const queueIndex = queue.indexOf(person);
                const ahead = queueIndex;
                const wait = getWaitMinutes(queue, queueIndex);
                return (
                  <div
                    className={`public-row ${index === 0 ? "next-up" : ""}`}
                    key={person.id}
                  >
                    <span className="public-position">{queueIndex + 1}</span>
                    <div className="public-person">
                      <strong>
                        {person.name}
                        {index === 0 && (
                          <span className="next-tag">PRÓXIMO</span>
                        )}
                      </strong>
                      <span>{person.service}</span>
                    </div>
                    <div className="public-ahead">
                      <strong>{formatWait(wait)}</strong>
                      <span>estimativa</span>
                      <small>
                        {ahead} {ahead === 1 ? "pessoa" : "pessoas"} na frente
                      </small>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty-list">Não há clientes aguardando.</div>
            )}
          </div>
          <div className="queue-explainer">
            <Clock3 size={14} /> Previsão aproximada calculada pela duração dos
            serviços.
          </div>
          <Link to="/entrar-na-fila" className="primary-button">
            Entrar na fila
          </Link>
          {notice && (
            <div className="notice-bar">
              <Check size={15} />
              {notice}
            </div>
          )}
          {notifications.length > 0 && (
            <div className="notification-summary">
              <strong>🔔 Fila atualizada</strong>
              <span>
                {notifications.length} notificações individuais simuladas após a
                última finalização.
              </span>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

function LivePublicQueue() {
  const location = useLocation();
  const stateQueueEntryId = location.state?.highlightQueueEntryId;
  const rememberedQueueEntryIds = readSavedQueueEntryIds();
  const trackedQueueEntryIds = [
    ...new Set(
      [...rememberedQueueEntryIds, stateQueueEntryId]
        .filter((id) => id != null)
        .map(String)
    ),
  ];
  const trackedQueueEntryIdSet = new Set(trackedQueueEntryIds);
  const highlightQueueEntryId = String(
    stateQueueEntryId ?? trackedQueueEntryIds[trackedQueueEntryIds.length - 1] ?? ""
  ) || null;
  const [queue, setQueue] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => {
    if (stateQueueEntryId != null) rememberQueueEntryId(stateQueueEntryId);
  }, [stateQueueEntryId]);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const nextQueue = await fetchPublicQueue();
        if (active) {
          setQueue(nextQueue);
          setError("");
        }
      } catch (loadError) {
        if (active)
          setError(loadError.message || "Não foi possível carregar a fila.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh();
    const unsubscribe = subscribeToPublicQueue(() => {
      void refresh();
    });
    const interval = window.setInterval(() => {
      void refresh();
    }, 15000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(interval);
    };
  }, []);
  useEffect(() => {
    if (
      !highlightQueueEntryId ||
      !queue.some(
        (person) => String(person.queue_entry_id) === highlightQueueEntryId
      )
    )
      return;
    document
      .getElementById(`queue-entry-${highlightQueueEntryId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlightQueueEntryId, queue]);
  const isLive = !loading && !error;
  const current = queue.find((person) => person.status === "serving");
  const currentIsOwnEntry = current
    ? trackedQueueEntryIdSet.has(String(current.queue_entry_id))
    : false;
  const waiting = queue.filter((person) => person.status === "waiting");
  const ownEntries = queue.filter((person) =>
    trackedQueueEntryIdSet.has(String(person.queue_entry_id))
  );
  useEffect(() => {
    if (!current?.started_at) return undefined;
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [current?.started_at]);
  return (
    <main className="page home-page">
      <section className="queue-section" id="fila">
        <div className="section-heading">
          <span>ACOMPANHE EM TEMPO REAL</span>
          <h2>Fila de hoje</h2>
          <p>Veja quem está cortando e quanto falta para sua vez.</p>
        </div>
        <section className="panel queue-panel">
          <div className="panel-heading">
            <h1>Fila da Barbearia</h1>
            <span
              className={`live-badge ${isLive ? "is-live" : "offline-badge"} ${
                error ? "is-error" : ""
              } ${loading ? "is-loading" : ""
              }`}
              role="status"
              aria-live="polite"
            >
              <i className="live-indicator" aria-hidden="true" />
              {error
                ? "Conexão pendente"
                : loading
                ? "Conectando…"
                : queue.length
                ? "Ao vivo agora"
                : "Fila vazia"}
            </span>
          </div>
          {ownEntries.map((ownEntry) => (
            <section
              key={String(ownEntry.queue_entry_id)}
              className={`own-queue-status ${
                ownEntry.status === "serving" ? "is-serving" : ""
              }`}
              aria-live="polite"
              aria-atomic="true"
            >
              <div className="own-queue-status-heading">
                <span className="overline">
                  {ownEntry.status === "serving"
                    ? "SUA VEZ CHEGOU"
                    : "SUA POSIÇÃO ATUAL"}
                </span>
                {ownEntries.length > 1 && (
                  <span className="own-queue-person">
                    {ownEntry.display_name}
                  </span>
                )}
                <span className="own-queue-live">
                  <i className="live-indicator" aria-hidden="true" />
                  Atualizado ao vivo
                </span>
              </div>
              <div className="own-queue-status-details">
                <div>
                  <span>Posição</span>
                  <strong>
                    {ownEntry.status === "serving"
                      ? "Em atendimento"
                      : `#${ownEntry.position}`}
                  </strong>
                </div>
                <div>
                  <span>Tempo estimado</span>
                  <strong>
                    {ownEntry.status === "serving"
                      ? "Atendimento em andamento"
                      : formatWait(ownEntry.estimated_wait_minutes)}
                  </strong>
                </div>
                {ownEntry.status === "waiting" && (
                  <small>
                    {ownEntry.people_ahead} {ownEntry.people_ahead === 1 ? "pessoa" : "pessoas"} na sua frente
                  </small>
                )}
              </div>
            </section>
          ))}
          {current ? (
            <div
              id={
                String(current.queue_entry_id) === highlightQueueEntryId
                  ? "queue-entry-" + current.queue_entry_id
                  : undefined
              }
              className={
                currentIsOwnEntry
                  ? "current-public is-own-queue"
                  : "current-public"
              }
            >
              <span className="overline">
                {currentIsOwnEntry
                  ? "VOCÊ ESTÁ SENDO ATENDIDO"
                  : "AGORA CORTANDO"}
              </span>
              <span className={`entry-origin-tag ${current.entry_type === "in_person" ? "is-in-person" : "is-online"}`}>
                {current.entry_type === "in_person" ? "PRESENCIAL" : "ONLINE"}
              </span>
              {current.started_at && (
                <div className="current-live-timing">
                  <span className="current-start">
                    Começou às {formatTime(current.started_at)}
                  </span>
                  <span className="current-elapsed" role="timer">
                    Cortando há{" "}
                    <strong>
                      {formatElapsed(current.started_at, clockNow)}
                    </strong>
                  </span>
                </div>
              )}
              <h2>{current.display_name}</h2>
              <p>{current.service_name}</p>
            </div>
          ) : (
            <div className="empty-current">
              <span className="overline">EM ATENDIMENTO</span>
              <h2>
                {loading ? "Carregando fila…" : "Nenhum atendimento iniciado"}
              </h2>
            </div>
          )}
          <div className="queue-list-heading">
            <h3>PRÓXIMOS DA FILA</h3>
            <span>{waiting.length} aguardando</span>
          </div>
          <div className="public-list">
            {waiting.map((person, index) => {
              const isOwnEntry = trackedQueueEntryIdSet.has(
                String(person.queue_entry_id)
              );
              return (
                <div
                  id={
                    String(person.queue_entry_id) === highlightQueueEntryId
                      ? "queue-entry-" + person.queue_entry_id
                      : undefined
                  }
                  className={
                    isOwnEntry
                      ? "public-row is-own-queue" +
                        (index === 0 ? " next-up" : "")
                      : "public-row" + (index === 0 ? " next-up" : "")
                  }
                  key={person.queue_entry_id}
                >
                  <span className="public-position">{person.position}</span>
                  <div className="public-person">
                    <strong>
                      {person.display_name}
                      {isOwnEntry && <span className="you-tag">VOCÊ</span>}
                      {index === 0 && <span className="next-tag">PRÓXIMO</span>}
                    </strong>
                    <span>{person.service_name}</span>
                    <span className={`entry-origin-tag ${person.entry_type === "in_person" ? "is-in-person" : "is-online"}`}>
                      {person.entry_type === "in_person" ? "PRESENCIAL" : "ONLINE"}
                    </span>
                  </div>
                  <div className="public-ahead">
                    <strong>{formatWait(person.estimated_wait_minutes)}</strong>
                    <span>estimativa</span>
                    <small>
                      {person.people_ahead}{" "}
                      {person.people_ahead === 1 ? "pessoa" : "pessoas"} na
                      frente
                    </small>
                  </div>
                </div>
              );
            })}
            {!waiting.length && !loading && !error && (
              <div className="empty-list">Não há clientes aguardando.</div>
            )}
          </div>
          {error && (
            <div className="setup-notice">
              <strong>Fila ainda não conectada ao banco</strong>
              <span>{error}</span>
              <span>
                A consulta pública usa a função segura{" "}
                <code>get_public_queue</code> para não expor telefones nem
                liberar leitura direta da tabela.
              </span>
            </div>
          )}
          <div className="queue-explainer">
            <Clock3 size={14} /> Atualização em tempo real e previsão aproximada
            de espera.
          </div>
        </section>
      </section>
    </main>
  );
}

function QueuePage() {
  return <LivePublicQueue />;
}

function JoinQueue() {
  const navigate = useNavigate();
  const { addCustomer } = useQueue();
  const pixPaymentRef = useRef(null);
  const pixQrRef = useRef(null);
  const termsDialogRef = useRef(null);
  const termsTitleRef = useRef(null);
  const termsBackButtonRef = useRef(null);
  const [savedProfile, setSavedProfile] = useState(readLastOnlineEntry);
  const [serviceOptions, setServiceOptions] = useState(
    isSupabaseConfigured ? [] : services
  );
  const [servicesLoading, setServicesLoading] = useState(isSupabaseConfigured);
  const [businessHours, setBusinessHours] = useState(null);
  const [businessHoursLoading, setBusinessHoursLoading] = useState(
    isSupabaseConfigured
  );
  const [queueStatusReady, setQueueStatusReady] = useState(!isSupabaseConfigured);
  const [hasActiveCut, setHasActiveCut] = useState(false);
  const [queueStatusError, setQueueStatusError] = useState(false);
  const [businessClock, setBusinessClock] = useState(() => new Date());
  const [selected, setSelected] = useState("");
  const [missingField, setMissingField] = useState("");
  const [name, setName] = useState(savedProfile?.name ?? "");
  const [phone, setPhone] = useState(savedProfile?.phone ?? "");
  const [email, setEmail] = useState(savedProfile?.email ?? "");
  const nameInputRef = useRef(null);
  const phoneInputRef = useRef(null);
  const emailInputRef = useRef(null);
  const servicePickerRef = useRef(null);
  const [message, setMessage] = useState("");
  const [payment, setPayment] = useState(null);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [onlineEntryFeeCents, setOnlineEntryFeeCents] = useState(100);
  const [chargeServicePriceAtEntry, setChargeServicePriceAtEntry] = useState(false);
  const [onlineSettingsReady, setOnlineSettingsReady] = useState(!isSupabaseConfigured);
  const [onlineEntriesEnabled, setOnlineEntriesEnabled] = useState(true);
  const [onlineSettingsError, setOnlineSettingsError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    const timer = window.setInterval(() => setBusinessClock(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let active = true;
    const refreshQueueStatus = async () => {
      try {
        const currentQueue = await fetchPublicQueue();
        if (!active) return;
        setHasActiveCut(currentQueue.some((entry) => entry.status === "serving"));
        setQueueStatusError(false);
      } catch {
        if (!active) return;
        setHasActiveCut(false);
        setQueueStatusError(true);
      } finally {
        if (active) setQueueStatusReady(true);
      }
    };
    void refreshQueueStatus();
    const unsubscribe = subscribeToPublicQueue(() => void refreshQueueStatus());
    const timer = window.setInterval(() => void refreshQueueStatus(), 12000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!termsOpen) return undefined;
    const frame = window.requestAnimationFrame(() => termsTitleRef.current?.focus());
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setTermsOpen(false);
        setTermsAccepted(false);
      } else if (event.key === "Tab") {
        const focusable = termsDialogRef.current?.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), [tabindex="0"]'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === termsTitleRef.current)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [termsOpen]);
  useEffect(() => {
    if (!termsOpen || !termsAccepted) return undefined;
    const frame = window.requestAnimationFrame(() => {
      termsBackButtonRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [termsOpen, termsAccepted]);
  useEffect(() => {
    if (!payment?.requestId) return undefined;
    const frame = window.requestAnimationFrame(() => {
      (pixQrRef.current ?? pixPaymentRef.current)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [payment?.requestId, payment?.qrCodeBase64]);
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    let active = true;
    Promise.all([
      fetchActiveServices(),
      fetchPublicOnlineEntryFee(),
      fetchPublicOnlineEntryMode(),
      fetchPublicOnlineEntriesEnabled(),
      fetchPublicBusinessHours(),
    ])
      .then(([items, feeCents, chargeServicePrice, entriesEnabled, hours]) => {
        if (!active) return;
        const mapped = items.map((item) => ({
          id: item.id,
          name: item.name,
          duration: item.duration_minutes,
          price_cents: item.price_cents,
        }));
        setServiceOptions(mapped);
        setSelected("");
        setBusinessHours(hours);
        setChargeServicePriceAtEntry(chargeServicePrice);
        setOnlineEntriesEnabled(entriesEnabled);
        setOnlineSettingsReady(true);
        if (Number.isInteger(feeCents) && feeCents > 0)
          setOnlineEntryFeeCents(feeCents);
      })
      .catch((loadError) => {
        if (active) {
          setOnlineSettingsError(true);
          setMessage(loadError.message);
        }
      })
      .finally(() => {
        if (active) {
          setServicesLoading(false);
          setBusinessHoursLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (
      !payment?.requestId ||
      !payment?.checkoutToken ||
      payment.status === "paid"
    )
      return undefined;
    let active = true;
    const check = async () => {
      try {
        const result = await fetchPixStatus({
          requestId: payment.requestId,
          checkoutToken: payment.checkoutToken,
        });
        if (!active) return;
        if (result.status === "paid" || result.queueStatus === "waiting") {
          if (payment.customerProfile) {
            try {
              window.localStorage.setItem(
                onlineEntryProfileKey,
                JSON.stringify(payment.customerProfile)
              );
              setSavedProfile(payment.customerProfile);
            } catch {
              // Payment confirmation and queue entry must not depend on browser storage.
            }
          }
          setPayment((current) =>
            current
              ? {
                  ...current,
                  status: "paid",
                  queueEntryId: result.queueEntryId ?? current.queueEntryId,
                }
              : current
          );
          setPaymentStatus(
            "Pagamento aprovado! Estamos preparando sua posição na fila…"
          );
        } else if (
          result.status === "failed" ||
          result.status === "refunded" ||
          result.queueStatus === "cancelled"
        ) {
          setPayment((current) =>
            current ? { ...current, status: result.status } : current
          );
          setPaymentStatus(
            "Este pagamento não foi aprovado. A entrada não foi liberada na fila."
          );
        }
      } catch {
        // Keep showing the last known state; the webhook and next poll can recover.
      }
    };
    void check();
    const timer = window.setInterval(() => {
      void check();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [payment?.requestId, payment?.checkoutToken, payment?.status, navigate]);
  useEffect(() => {
    if (payment?.status !== "paid" || !payment.queueEntryId) return undefined;
    const timer = window.setTimeout(() => {
      sessionStorage.removeItem("barber-pix-checkout-v1-request");
      sessionStorage.removeItem("barber-pix-checkout-v1-token");
      sessionStorage.removeItem("barber-pix-checkout-v1-data");
      navigate("/fila", {
        state: { highlightQueueEntryId: payment.queueEntryId },
        replace: true,
      });
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [payment?.status, payment?.queueEntryId, navigate]);
  const join = async (event) => {
    event.preventDefault();
    setMessage("");
    if (isSupabaseConfigured && !isBusinessOpen) {
      setMessage(
        businessHours
          ? "A barbearia está fechada. Você poderá entrar na fila durante o horário de funcionamento."
          : "Não foi possível confirmar o horário de funcionamento. Tente novamente mais tarde."
      );
      return;
    }
    if (isSupabaseConfigured && !onlineEntriesEnabled) {
      setMessage("As entradas online estão pausadas no momento. Procure a barbearia para entrar presencialmente.");
      return;
    }
    if (
      isSupabaseConfigured &&
      (!queueStatusReady || queueStatusError || !hasActiveCut)
    ) {
      setMessage(
        queueStatusError
          ? "Não foi possível confirmar se há um atendimento em andamento. Tente novamente em instantes."
          : "A entrada online só fica disponível enquanto houver alguém cortando."
      );
      return;
    }
    if (isSupabaseConfigured && !onlineSettingsReady) {
      setMessage("Não foi possível carregar as opções de cobrança. Atualize a página e tente novamente.");
      return;
    }
    const normalizedPhone = phone.replace(/\D/g, "");
    const emailLooksValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const missing = [
      {
        field: "name",
        invalid: !name.trim(),
        text: "Informe seu nome para continuar.",
        ref: nameInputRef,
      },
      {
        field: "name",
        invalid: Boolean(name.trim()) && name.trim().length < 2,
        text: "Digite seu nome com pelo menos 2 caracteres.",
        ref: nameInputRef,
      },
      {
        field: "phone",
        invalid: !phone.trim(),
        text: "Informe seu telefone para continuar.",
        ref: phoneInputRef,
      },
      {
        field: "phone",
        invalid: Boolean(phone.trim()) && (normalizedPhone.length < 10 || normalizedPhone.length > 13),
        text: "Confira o telefone. Informe DDD e número.",
        ref: phoneInputRef,
      },
      {
        field: "email",
        invalid: !email.trim(),
        text: "Informe seu e-mail para gerar o Pix.",
        ref: emailInputRef,
      },
      {
        field: "email",
        invalid: Boolean(email.trim()) && !emailLooksValid,
        text: "Digite um e-mail válido para gerar o Pix.",
        ref: emailInputRef,
      },
      {
        field: "service",
        invalid: !selected,
        text: "Selecione o serviço nos botões abaixo para continuar.",
        ref: servicePickerRef,
      },
    ].find((item) => item.invalid);
    if (missing) {
      setMissingField(missing.field);
      setMessage(missing.text);
      window.requestAnimationFrame(() => {
        const target =
          missing.field === "service"
            ? missing.ref.current?.querySelector('input[type="radio"]') ??
              missing.ref.current
            : missing.ref.current;
        target?.focus();
        missing.ref.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    if (!isSupabaseConfigured) {
      addCustomer({
        name: name.trim(),
        phone: normalizedPhone,
        service: selected,
        source: "Online",
      });
      setMessage(
        "Demonstração: nenhuma cobrança foi realizada. Sua posição foi adicionada à prévia."
      );
      return;
    }
    setTermsAccepted(false);
    setTermsOpen(true);
  };
  const generatePixAfterTermsAcceptance = async () => {
    if (!termsAccepted) return;
    setMessage("");
    if (!isBusinessOpen) {
      setTermsOpen(false);
      setMessage(
        "A barbearia está fechada. Você poderá gerar o Pix durante o horário de funcionamento."
      );
      return;
    }
    try {
      const entriesEnabled = await fetchPublicOnlineEntriesEnabled();
      setOnlineEntriesEnabled(entriesEnabled);
      if (!entriesEnabled) {
        setTermsOpen(false);
        setMessage("As entradas online foram pausadas. Procure a barbearia para entrar presencialmente.");
        return;
      }
    } catch {
      setTermsOpen(false);
      setMessage("Não foi possível confirmar se as entradas online estão liberadas. Tente novamente.");
      return;
    }
    try {
      const currentQueue = await fetchPublicQueue();
      if (!currentQueue.some((entry) => entry.status === "serving")) {
        setHasActiveCut(false);
        setTermsOpen(false);
        setMessage(
          "A entrada online só fica disponível enquanto houver alguém cortando."
        );
        return;
      }
      setHasActiveCut(true);
      setQueueStatusError(false);
    } catch {
      setQueueStatusError(true);
      setTermsOpen(false);
      setMessage(
        "Não foi possível confirmar se há um atendimento em andamento. Tente novamente em instantes."
      );
      return;
    }
    const service = serviceOptions.find((item) => item.name === selected);
    if (!service?.id) {
      setTermsOpen(false);
      setMissingField("service");
      setMessage("Selecione um serviço para continuar.");
      window.requestAnimationFrame(() => {
        servicePickerRef.current?.querySelector('input[type="radio"]')?.focus();
        servicePickerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
      return;
    }
    if (
      chargeServicePriceAtEntry &&
      (!Number.isInteger(service.price_cents) || service.price_cents < 1)
    ) {
      setTermsOpen(false);
      setMessage("Este serviço não tem um preço válido para a cobrança na entrada.");
      return;
    }
    setSubmitting(true);
    setTermsOpen(false);
    try {
      const requestKey = "barber-pix-checkout-v1";
      const checkoutData = {
        name: name.trim(),
        phone: phone.replace(/\D/g, ""),
        email: email.trim().toLowerCase(),
        serviceId: service.id,
      };
      const serializedData = JSON.stringify(checkoutData);
      const savedData = sessionStorage.getItem(`${requestKey}-data`);
      const savedRequestId = sessionStorage.getItem(`${requestKey}-request`);
      const savedToken = sessionStorage.getItem(`${requestKey}-token`);

      let requestId;
      let checkoutToken;
      if (savedData === serializedData && savedRequestId && savedToken) {
        requestId = savedRequestId;
        checkoutToken = savedToken;
      } else {
        requestId = crypto.randomUUID();
        checkoutToken = Array.from(
          crypto.getRandomValues(new Uint8Array(32)),
          (byte) => byte.toString(16).padStart(2, "0")
        ).join("");
        sessionStorage.setItem(`${requestKey}-data`, serializedData);
        sessionStorage.setItem(`${requestKey}-request`, requestId);
        sessionStorage.setItem(`${requestKey}-token`, checkoutToken);
      }
      const result = await createPixOrder({
        ...checkoutData,
        requestId,
        checkoutToken,
        termsAccepted: true,
        termsVersion: onlineQueueTermsVersion,
      });
      setPayment({
        ...result,
        requestId,
        checkoutToken,
        customerProfile: {
          name: checkoutData.name,
          phone: checkoutData.phone,
          email: checkoutData.email,
        },
      });
      setPaymentStatus(
        result.status === "processed"
          ? "Aguardando confirmação segura do pagamento…"
          : "Pix criado. A vaga entra na fila somente após confirmação do pagamento."
      );
    } catch (error) {
      setMessage(
        error.message ||
          "Não foi possível preparar o Pix. Tente novamente; a solicitação será reutilizada para evitar duplicidade."
      );
    } finally {
      setSubmitting(false);
    }
  };
  const clearMissingField = (field) => {
    if (missingField === field) {
      setMissingField("");
      setMessage("");
    }
  };
  const { dayOfWeek, minuteOfDay } = getSaoPauloTimeParts(businessClock);
  const todaysHours = businessHours?.find(
    (day) => Number(day.day_of_week) === dayOfWeek
  );
  const selectedService = serviceOptions.find((item) => item.name === selected);
  const displayedEntryFeeCents = chargeServicePriceAtEntry
    ? selectedService
      ? Number(selectedService.price_cents ?? 0)
      : null
    : onlineEntryFeeCents;
  const opensAt = todaysHours?.opens_at
    ? Number(todaysHours.opens_at.slice(0, 2)) * 60 +
      Number(todaysHours.opens_at.slice(3, 5))
    : null;
  const closesAt = todaysHours?.closes_at
    ? Number(todaysHours.closes_at.slice(0, 2)) * 60 +
      Number(todaysHours.closes_at.slice(3, 5))
    : null;
  const isBusinessOpen = Boolean(
    todaysHours?.is_open &&
      opensAt !== null &&
      closesAt !== null &&
      minuteOfDay >= opensAt &&
      minuteOfDay < closesAt
  );
  const copyPixCode = async () => {
    if (!payment?.qrCode) return;
    await navigator.clipboard.writeText(payment.qrCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  const startFreshPix = () => {
    sessionStorage.removeItem("barber-pix-checkout-v1-request");
    sessionStorage.removeItem("barber-pix-checkout-v1-token");
    sessionStorage.removeItem("barber-pix-checkout-v1-data");
    setPayment(null);
    setPaymentStatus("Você pode iniciar uma nova solicitação de pagamento.");
  };
  const clearSavedProfile = () => {
    try {
      window.localStorage.removeItem(onlineEntryProfileKey);
    } catch {}
    setSavedProfile(null);
    setName("");
    setPhone("");
    setEmail("");
  };
  if (payment?.status === "paid") {
    return (
      <main className="page narrow-page payment-approved-page">
        <section
          className="panel payment-approved-card"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <span className="payment-approved-icon">
            <Check size={30} strokeWidth={2.5} />
          </span>
          <span className="overline">PAGAMENTO CONFIRMADO</span>
          <h1>Pagamento aprovado!</h1>
          <p>
            Sua entrada foi confirmada. Estamos atualizando sua posição na fila.
          </p>
          <span className="queue-transition">
            <i aria-hidden="true" />
            Preparando sua fila
          </span>
        </section>
      </main>
    );
  }
  return (
    <main className="page narrow-page join-page">
      <section className="panel form-panel">
        <Link to="/" className="back-link">
          <ArrowLeft size={15} /> Voltar para a fila
        </Link>
        <h1>Entre na fila de casa</h1>
        <p className="intro">Preencha seus dados e escolha o serviço.</p>
        <p className="saved-entry-note">
          {savedProfile ? (
            <>
              Dados da última entrada carregados deste aparelho.{" "}
              <button type="button" onClick={clearSavedProfile}>
                Limpar dados salvos
              </button>
            </>
          ) : (
            "Após a entrada ser confirmada, seus dados ficam salvos neste aparelho para facilitar a próxima vez."
          )}
        </p>
        <form onSubmit={join} noValidate>
          <label className={`field-label ${missingField === "name" ? "has-error" : ""}`}>
            Nome
            <input
              ref={nameInputRef}
              value={name}
              aria-invalid={missingField === "name"}
              onChange={(event) => {
                setName(event.target.value);
                clearMissingField("name");
              }}
              placeholder="Seu nome"
            />
          </label>
          <label className={`field-label ${missingField === "phone" ? "has-error" : ""}`}>
            Telefone
            <input
              ref={phoneInputRef}
              value={phone}
              aria-invalid={missingField === "phone"}
              onChange={(event) => {
                setPhone(event.target.value);
                clearMissingField("phone");
              }}
              placeholder="(71) 99999-9999"
              inputMode="tel"
              autoComplete="tel"
            />
          </label>
          <label className={`field-label ${missingField === "email" ? "has-error" : ""}`}>
            E-mail para o pagamento
            <input
              ref={emailInputRef}
              type="email"
              value={email}
              aria-invalid={missingField === "email"}
              onChange={(event) => {
                setEmail(event.target.value);
                clearMissingField("email");
              }}
              placeholder="voce@email.com"
              autoComplete="email"
            />
            <small className="field-help">
              Necessário para gerar o Pix pelo Mercado Pago.
            </small>
          </label>
          <div
            className={`service-picker ${missingField === "service" ? "has-error" : ""}`}
            ref={servicePickerRef}
            tabIndex={-1}
          >
            <span className="field-label">Escolha o serviço</span>
            <div
              className="service-list"
              role="radiogroup"
              aria-label="Escolha o serviço"
              aria-required="true"
              aria-invalid={missingField === "service"}
            >
              {servicesLoading ? (
                <p className="service-picker-empty">Carregando serviços…</p>
              ) : serviceOptions.length ? (
                serviceOptions.map((service) => (
                  <label
                    className={`service-option ${
                      selected === service.name ? "selected" : ""
                    }`}
                    key={service.id ?? service.name}
                  >
                    <input
                      className="service-option-radio"
                      type="radio"
                      name="online-service"
                      value={service.name}
                      checked={selected === service.name}
                      onChange={() => {
                        setSelected(service.name);
                        setMissingField("");
                        setMessage("");
                      }}
                    />
                    <span className="service-option-copy">
                      <strong>{service.name}</strong>
                      <small>
                        {service.duration} min
                        {service.price_cents != null
                          ? ` · ${formatMoney(service.price_cents)}`
                          : ""}
                      </small>
                    </span>
                    {selected === service.name && (
                      <Check size={18} aria-hidden="true" />
                    )}
                  </label>
                ))
              ) : (
                <p className="service-picker-empty">
                  Nenhum serviço disponível no momento.
                </p>
              )}
            </div>
          </div>
          <div className="entry-fee">
            <span>Entrada online</span>
            <strong>
              {displayedEntryFeeCents == null
                ? "Selecione um serviço"
                : formatMoney(displayedEntryFeeCents)}
            </strong>
            <small>
              {chargeServicePriceAtEntry
                ? "Corresponde ao preço do serviço selecionado e será descontada do valor final. "
                : "Valor fixo, descontado do valor final. "}
              {isSupabaseConfigured
                ? "A vaga só será criada após confirmação do pagamento."
                : "Na prévia, nenhum pagamento é processado."}
            </small>
          </div>
          {isSupabaseConfigured && (
            <p className={`entry-hours-status ${isBusinessOpen ? "is-open" : "is-closed"}`}>
              {businessHoursLoading
                ? "Verificando horário de funcionamento…"
                : isBusinessOpen
                ? `Barbearia aberta até ${todaysHours.closes_at.slice(0, 5)}.`
                : !todaysHours
                ? "Não foi possível confirmar o horário. A entrada online está bloqueada."
                : todaysHours?.is_open && todaysHours.opens_at
                ? `Barbearia fechada agora. Atendimento hoje das ${todaysHours.opens_at.slice(0, 5)} às ${todaysHours.closes_at.slice(0, 5)}.`
                : "Barbearia fechada hoje. Não é possível entrar na fila online."}
            </p>
          )}
          {isSupabaseConfigured && !onlineEntriesEnabled && (
            <p className="entry-hours-status is-closed" role="status">
              Entradas online pausadas. O atendimento presencial continua disponível.
            </p>
          )}
          {isSupabaseConfigured && queueStatusReady && !queueStatusError && !hasActiveCut && (
            <p className="entry-hours-status is-closed" role="status">
              A entrada online não é permitida sem atendimento em andamento.
            </p>
          )}
          {isSupabaseConfigured && queueStatusError && (
            <p className="entry-hours-status is-closed" role="status">
              Não foi possível confirmar se há alguém cortando. A entrada online está bloqueada.
            </p>
          )}
          <button
            type="submit"
            className={`primary-button ${
              isSupabaseConfigured &&
              (!onlineEntriesEnabled ||
                (queueStatusReady && !queueStatusError && !hasActiveCut))
                ? "is-online-entry-paused"
                : ""
            }`}
            disabled={
              submitting ||
              servicesLoading ||
              (isSupabaseConfigured && !onlineSettingsReady) ||
              (isSupabaseConfigured && !onlineEntriesEnabled) ||
              (isSupabaseConfigured && (businessHoursLoading || !isBusinessOpen)) ||
              (isSupabaseConfigured && (!queueStatusReady || queueStatusError || !hasActiveCut)) ||
              payment?.status === "paid"
            }
          >
            {servicesLoading
              ? "Carregando serviços…"
              : isSupabaseConfigured && !onlineSettingsReady
              ? onlineSettingsError
                ? "Cobrança indisponível"
                : "Carregando cobrança…"
              : businessHoursLoading
              ? "Verificando horário…"
              : isSupabaseConfigured && !isBusinessOpen
              ? "Fila online fechada"
              : isSupabaseConfigured && !queueStatusReady
              ? "Verificando atendimento…"
              : isSupabaseConfigured && queueStatusError
              ? "Verificação indisponível"
              : isSupabaseConfigured && !hasActiveCut
              ? "NÃO PERMITIDA ENTRADA ONLINE SEM ATENDIMENTO EM ANDAMENTO"
              : isSupabaseConfigured && !onlineEntriesEnabled
              ? "Entradas online pausadas"
              : submitting
              ? "Preparando Pix…"
              : isSupabaseConfigured
              ? "Gerar Pix"
              : "Simular entrada na fila"}
          </button>
        </form>
        {message && (
          <div className="form-message" role="alert" aria-live="polite">
            {message}
          </div>
        )}
        {payment && (
          <section
            className="pix-payment"
            aria-live="polite"
            ref={pixPaymentRef}
          >
            <h2>Pagamento Pix</h2>
            <p>{paymentStatus}</p>
            {payment.status !== "paid" &&
              payment.status !== "failed" &&
              payment.status !== "refunded" && (
                <>
                  <strong className="pix-amount">
                    {formatMoney(payment.amountCents ?? displayedEntryFeeCents ?? onlineEntryFeeCents)}
                  </strong>
                  {payment.qrCodeBase64 && (
                    <img
                      ref={pixQrRef}
                      className="pix-qr"
                      src={`data:image/png;base64,${payment.qrCodeBase64}`}
                      alt="QR Code Pix"
                    />
                  )}
                  {payment.qrCode && (
                    <div className="pix-copy">
                      <label htmlFor="pix-copy-code">Pix copia e cola</label>
                      <textarea
                        id="pix-copy-code"
                        value={payment.qrCode}
                        readOnly
                      />
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={copyPixCode}
                      >
                        <Copy size={14} />
                        {copied ? "Copiado" : "Copiar código Pix"}
                      </button>
                    </div>
                  )}
                  {payment.ticketUrl && (
                    <a
                      className="pix-ticket"
                      href={payment.ticketUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir pagamento no Mercado Pago
                    </a>
                  )}
                </>
              )}
            {(payment.status === "failed" || payment.status === "refunded") && (
              <button
                type="button"
                className="secondary-button"
                onClick={startFreshPix}
              >
                Iniciar novo Pix
              </button>
            )}
          </section>
        )}
      </section>
      {termsOpen && (
        <div
          className="queue-terms-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setTermsOpen(false);
              setTermsAccepted(false);
            }
          }}
        >
          <section
            className="queue-terms-dialog"
            ref={termsDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="queue-terms-title"
            aria-describedby="queue-terms-description"
          >
            <span className="overline">ANTES DE GERAR O PIX</span>
            <h2 id="queue-terms-title" ref={termsTitleRef} tabIndex={-1}>
              Termo de responsabilidade da entrada online
            </h2>
            <div className="queue-terms-copy" id="queue-terms-description">
              <p>
                {chargeServicePriceAtEntry ? (
                  <>A entrada online de <strong>{formatMoney(displayedEntryFeeCents)}</strong> corresponde ao preço cadastrado do serviço escolhido e será abatida integralmente desse serviço.</>
                ) : (
                  <>A entrada online de <strong>{formatMoney(displayedEntryFeeCents)}</strong> será abatida do valor final do serviço.</>
                )}
              </p>
              <p className="queue-terms-attendance-warning">
                Devo estar presente na barbearia quando minha vez for chamada. Se eu não estiver, perderei minha vez e o valor da entrada não será reembolsado, exceto quando a legislação aplicável determinar o contrário.
              </p>
              <p>
                Minha posição só será confirmada depois que o pagamento for aprovado. Os tempos de espera exibidos são estimativas e podem mudar conforme os atendimentos.
              </p>
              <p className="queue-terms-legal-note">
                Este termo não elimina direitos garantidos pela legislação de defesa do consumidor.
              </p>
            </div>
            <label className="queue-terms-accept">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(event) => setTermsAccepted(event.target.checked)}
              />
              <span>Li e aceito o termo de responsabilidade acima.</span>
            </label>
            <div className="queue-terms-actions">
              <button
                type="button"
                className="secondary-button"
                ref={termsBackButtonRef}
                onClick={() => {
                  setTermsOpen(false);
                  setTermsAccepted(false);
                }}
              >
                Voltar
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={!termsAccepted || submitting}
                onClick={() => void generatePixAfterTermsAcceptance()}
              >
                {submitting ? "Preparando Pix…" : "Aceitar e gerar Pix"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function OwnerLogin({ accessMessage = "" }) {
  const { configured, signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(accessMessage);
  const [submitting, setSubmitting] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (authError) {
      const message = String(authError?.message ?? "").toLowerCase();
      if (message.includes("invalid login credentials"))
        setError(
          "E-mail ou senha incorretos. Confira os dados e tente novamente."
        );
      else if (
        message.includes("não está autorizada") ||
        message.includes("not authorized")
      )
        setError(
          "Esta conta não está autorizada como proprietária. Peça ao proprietário para conferir o cadastro em admin_users."
        );
      else if (
        message.includes("permission denied") ||
        message.includes("row-level security") ||
        message.includes("42501")
      )
        setError(
          "Acesso negado ao validar a autorização. Confira se esta conta está cadastrada em admin_users."
        );
      else if (message.includes("fetch") || message.includes("network"))
        setError(
          "Não foi possível conectar ao Supabase. Confira a conexão e tente novamente."
        );
      else
        setError(
          "Não foi possível validar o acesso. Confira a conexão e tente novamente."
        );
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <main className="page narrow-page">
      <section className="panel form-panel owner-panel">
        <div className="owner-icon">
          <ShieldCheck size={22} />
        </div>
        <h1>Acesso do proprietário</h1>
        <p className="intro">
          Entre com o usuário autorizado em <code>public.admin_users</code>.
        </p>
        <form onSubmit={submit}>
          <label className="field-label">
            E-mail
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="E-mail do proprietário"
              required
            />
          </label>
          <label className="field-label">
            Senha
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Sua senha"
              required
            />
          </label>
          <button
            type="submit"
            className="primary-button"
            disabled={!configured || submitting}
          >
            {submitting ? "Entrando…" : "Entrar"}
          </button>
        </form>
        {error && <div className="form-message auth-error">{error}</div>}
        {!configured && (
          <div className="setup-notice">
            <strong>Conexão ainda não configurada</strong>
            <span>
              Crie <code>.env.local</code> na raiz do projeto com{" "}
              <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_KEY</code>{" "}
              (ou <code>VITE_SUPABASE_ANON_KEY</code>). Use a chave pública
              (anon/publishable); nunca coloque a service_role no frontend.
            </span>
          </div>
        )}
        <Link to="/demo/admin" className="demo-link">
          Abrir prévia demonstrativa do painel
        </Link>
      </section>
    </main>
  );
}

function AdminArea({ history = false, control = false, dashboard = false, add = false }) {
  const { user, isAdmin, loading, signOut } = useAuth();
  const [error, setError] = useState("");
  if (loading)
    return (
      <main className="page">
        <p className="help-text">Verificando acesso do proprietário…</p>
      </main>
    );
  if (!user || !isAdmin)
    return (
      <OwnerLogin
        accessMessage={
          user
            ? "Esta conta autenticada não está autorizada como proprietária. Entre com uma conta cadastrada em admin_users."
            : ""
        }
      />
    );
  const logout = async () => {
    try {
      await signOut();
    } catch (logoutError) {
      setError(logoutError.message);
    }
  };
  if (control)
    return (
      <AdminControlsPage
        email={user.email}
        onSignOut={logout}
        signOutError={error}
      />
    );
  if (dashboard)
    return (
      <WeeklyDashboard
        email={user.email}
        onSignOut={logout}
        signOutError={error}
      />
    );
  return (
    <LiveAdminDashboard
      add={add}
      history={history}
      email={user.email}
      onSignOut={logout}
      signOutError={error}
    />
  );
}

function AdminControlsPage({ email, onSignOut, signOutError }) {
  const [hours, setHours] = useState(businessDays);
  const [serviceItems, setServiceItems] = useState([]);
  const [onlineEntryFee, setOnlineEntryFee] = useState("1.00");
  const [chargeServicePriceAtEntry, setChargeServicePriceAtEntry] = useState(false);
  const [onlineEntriesEnabled, setOnlineEntriesEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingEntryFee, setSavingEntryFee] = useState(false);
  const [savingEntryMode, setSavingEntryMode] = useState(false);
  const [savingOnlineEntries, setSavingOnlineEntries] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAdminControls(),
      fetchPublicOnlineEntryFee(),
      fetchPublicOnlineEntryMode(),
      fetchPublicOnlineEntriesEnabled(),
    ])
      .then(([result, feeCents, chargeServicePrice, entriesEnabled]) => {
        if (!active) return;
        const savedHours = new Map(
          (result?.hours ?? []).map((day) => [Number(day.day_of_week), day])
        );
        setHours(
          businessDays.map((day) => ({
            ...day,
            ...(savedHours.get(day.day_of_week) ?? {}),
          }))
        );
        setServiceItems(
          (result?.services ?? []).map((service) => ({
            ...service,
            price_value: ((service.price_cents ?? 0) / 100).toFixed(2),
          }))
        );
        if (Number.isInteger(feeCents) && feeCents > 0)
          setOnlineEntryFee((feeCents / 100).toFixed(2));
        setChargeServicePriceAtEntry(chargeServicePrice);
        setOnlineEntriesEnabled(entriesEnabled);
      })
      .catch((loadError) => {
        if (active)
          setError(
            loadError.message || "Não foi possível carregar as configurações."
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateDay = (dayNumber, changes) =>
    setHours((current) =>
      current.map((day) =>
        day.day_of_week === dayNumber ? { ...day, ...changes } : day
      )
    );
  const updateService = (serviceId, changes) =>
    setServiceItems((current) =>
      current.map((service) =>
        service.id === serviceId ? { ...service, ...changes } : service
      )
    );
  const saveEntryFee = async () => {
    setError("");
    setNotice("");
    const amount = Number(onlineEntryFee);
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 20000) {
      setError("O valor da entrada deve ficar entre R$ 0,01 e R$ 20.000,00.");
      return;
    }
    setSavingEntryFee(true);
    try {
      const savedCents = await saveOnlineEntryFee(Math.round(amount * 100));
      setOnlineEntryFee((savedCents / 100).toFixed(2));
      setNotice(
        "Valor da entrada salvo. Ele será aplicado aos novos pagamentos; Pix já gerados mantêm o valor original."
      );
    } catch (saveError) {
      setError(
        saveError.message || "Não foi possível salvar o valor da entrada."
      );
    } finally {
      setSavingEntryFee(false);
    }
  };
  const saveEntryMode = async () => {
    setError("");
    setNotice("");
    setSavingEntryMode(true);
    try {
      const savedMode = await saveOnlineEntryMode(chargeServicePriceAtEntry);
      setChargeServicePriceAtEntry(savedMode);
      setNotice(
        savedMode
          ? "Cobrança pelo preço do serviço ativada para novas entradas."
          : "Cobrança pelo preço do serviço desativada. Novas entradas usarão o valor fixo."
      );
    } catch (saveError) {
      setError(saveError.message || "Não foi possível salvar a opção de cobrança.");
    } finally {
      setSavingEntryMode(false);
    }
  };
  const toggleOnlineEntries = async (enabled) => {
    setError("");
    setNotice("");
    setSavingOnlineEntries(true);
    try {
      const savedEnabled = await saveOnlineEntriesEnabled(enabled);
      setOnlineEntriesEnabled(savedEnabled);
      setNotice(savedEnabled
        ? "Novas entradas online liberadas. O atendimento presencial segue normalmente."
        : "Novas entradas online pausadas. A barbearia continua aberta para atendimento presencial.");
    } catch (saveError) {
      setError(saveError.message || "Não foi possível atualizar as entradas online.");
    } finally {
      setSavingOnlineEntries(false);
    }
  };
  const save = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (
      hours.some(
        (day) =>
          day.is_open &&
          (!day.opens_at || !day.closes_at || day.opens_at >= day.closes_at)
      )
    ) {
      setError(
        "Confira os horários: o fechamento precisa ser depois da abertura."
      );
      return;
    }
    if (
      serviceItems.some(
        (service) =>
          !service.name.trim() ||
          Number(service.duration_minutes) < 5 ||
          Number(service.duration_minutes) > 240 ||
          !Number.isFinite(Number(service.price_value)) ||
          Number(service.price_value) < 0
      )
    ) {
      setError("Confira os nomes, durações e preços dos serviços.");
      return;
    }
    setSaving(true);
    try {
      await saveAdminControls({
        hours: hours.map(({ day_of_week, is_open, opens_at, closes_at }) => ({
          day_of_week,
          is_open,
          opens_at: is_open ? opens_at : null,
          closes_at: is_open ? closes_at : null,
        })),
        services: serviceItems.map(
          ({ id, name, duration_minutes, price_value, active }) => ({
            id,
            name: name.trim(),
            duration_minutes: Number(duration_minutes),
            price_cents: Math.round(Number(price_value) * 100),
            active,
          })
        ),
      });
      setNotice(
        "Configurações salvas. A fila pública e as novas entradas já usam esses dados."
      );
    } catch (saveError) {
      setError(
        saveError.message || "Não foi possível salvar as configurações."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="page control-page">
      <AdminSubnav />
      <div className="admin-heading">
        <div>
          <span className="overline">ÁREA DO PROPRIETÁRIO · {email}</span>
          <h1>Controle da barbearia</h1>
          <p className="intro">
            Ajuste os horários, serviços e tempos usados nas estimativas da
            fila.
          </p>
        </div>
        <button
          type="button"
          className="secondary-button signout-button"
          onClick={onSignOut}
        >
          Sair
        </button>
      </div>
      {signOutError && (
        <div className="auth-error form-message">{signOutError}</div>
      )}
      {error && <div className="auth-error form-message">{error}</div>}
      {notice && (
        <div className="notice-bar">
          <Check size={15} />
          {notice}
        </div>
      )}
      {loading ? (
        <section className="panel control-panel">
          <p className="help-text">Carregando configurações…</p>
        </section>
      ) : (
        <form className="control-layout" onSubmit={save}>
          <details className="panel control-panel control-accordion">
            <summary className="control-accordion-heading">
              <span className="overline">EXPEDIENTE</span>
              <strong>Horários de atendimento</strong>
              <small>Escolha os dias abertos e defina os horários.</small>
            </summary>
            <div className="control-accordion-content">
            <div className="control-hours-grid">
              {hours.map((day) => (
                <div
                  className={`control-day-card ${day.is_open ? "is-open" : "is-closed"}`}
                  key={day.day_of_week}
                >
                  <label className="control-day-toggle">
                    <input
                      type="checkbox"
                      checked={Boolean(day.is_open)}
                      onChange={(event) =>
                        updateDay(day.day_of_week, {
                          is_open: event.target.checked,
                          opens_at: event.target.checked
                            ? day.opens_at || "08:00"
                            : null,
                          closes_at: event.target.checked
                            ? day.closes_at ||
                              (day.day_of_week === 0 ? "13:00" : "20:00")
                            : null,
                        })
                      }
                    />
                    <span className="control-day-copy">
                      <strong>{day.name}</strong>
                      <small className={`control-day-status ${day.is_open ? "is-open" : "is-closed"}`}>
                        {day.is_open ? "Aberto" : "Fechado"}
                      </small>
                    </span>
                  </label>
                  {day.is_open && (
                    <div className="control-time-fields">
                      <label>
                        Abre
                        <input
                          type="time"
                          value={day.opens_at ?? "08:00"}
                          onChange={(event) =>
                            updateDay(day.day_of_week, {
                              opens_at: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Fecha
                        <input
                          type="time"
                          value={day.closes_at ?? "20:00"}
                          onChange={(event) =>
                            updateDay(day.day_of_week, {
                              closes_at: event.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              className="primary-button control-save"
              type="submit"
              disabled={saving}
            >
              {saving ? "Salvando…" : "Salvar horários"}
            </button>
            </div>
          </details>
          <details className="panel control-panel control-accordion">
            <summary className="control-accordion-heading">
              <span className="overline">ENTRADA ONLINE</span>
              <strong>Valor para entrar na fila</strong>
              <small>O valor é cobrado via Pix e só vale para novos pagamentos.</small>
            </summary>
            <div className="control-accordion-content">
            <label className="control-entry-mode-toggle">
              <input
                type="checkbox"
                checked={chargeServicePriceAtEntry}
                onChange={(event) =>
                  setChargeServicePriceAtEntry(event.target.checked)
                }
              />
              <span>
                <strong>Cobrar na entrada o preço do serviço selecionado</strong>
                <small>
                  Desativada, a fila online cobra apenas o valor fixo configurado abaixo.
                </small>
              </span>
            </label>
            <label className="entry-fee-setting">
              Valor fixo da entrada (R$)
              <input
                type="number"
                min="0.01"
                max="20000"
                step="0.01"
                value={onlineEntryFee}
                onChange={(event) => setOnlineEntryFee(event.target.value)}
              />
            </label>
            <p className="control-note">
              Alterar o valor não modifica Pix que já foram gerados.
            </p>
            <button
              type="button"
              className="primary-button control-save"
              onClick={() => void saveEntryFee()}
              disabled={savingEntryFee}
            >
              {savingEntryFee ? "Salvando…" : "Salvar valor da entrada"}
            </button>
            <button
              type="button"
              className="secondary-button control-save"
              onClick={() => void saveEntryMode()}
              disabled={savingEntryMode}
            >
              {savingEntryMode ? "Salvando opção…" : "Salvar opção de cobrança"}
            </button>
            </div>
          </details>
          <details className="panel control-panel control-accordion">
            <summary className="control-accordion-heading">
              <span className="overline">DISPONIBILIDADE</span>
              <strong>Disponibilidade online</strong>
              <small>Confira o status e controle novas entradas pela internet.</small>
            </summary>
            <div className="control-accordion-content">
            <div className={`online-entry-availability ${onlineEntriesEnabled ? "is-enabled" : "is-paused"}`}>
              <div className="online-entry-status">
                <span className="overline">DISPONIBILIDADE</span>
                <strong>{onlineEntriesEnabled ? "Entradas online liberadas" : "Entradas online pausadas"}</strong>
                <p>{onlineEntriesEnabled ? "A barbearia está recebendo novas entradas pela internet." : "A fila presencial continua funcionando normalmente."}</p>
              </div>
              <button
                type="button"
                className={`online-entry-toggle ${onlineEntriesEnabled ? "pause-online" : "allow-online"}`}
                onClick={() => void toggleOnlineEntries(!onlineEntriesEnabled)}
                disabled={savingOnlineEntries}
              >
                {savingOnlineEntries ? "Atualizando…" : onlineEntriesEnabled ? "Pausar entrada online" : "Permitir entrada online"}
              </button>
            </div>
            </div>
          </details>
          <details className="panel control-panel control-accordion">
            <summary className="control-accordion-heading">
              <span className="overline">CATÁLOGO</span>
              <strong>Serviços e duração</strong>
              <small>O preço não altera o valor fixo da entrada. Para cobrar o preço do serviço no Pix, ative a opção acima.</small>
            </summary>
            <div className="control-accordion-content">
            <div className="control-service-list">
              {serviceItems.map((service, index) => (
                <article
                  className={`control-service-card ${
                    !service.active ? "service-disabled" : ""
                  }`}
                  key={service.id}
                >
                  <div className="control-service-card-header">
                    <span>Serviço {String(index + 1).padStart(2, "0")}</span>
                    <span
                      className={`control-service-status ${
                        service.active ? "is-active" : "is-paused"
                      }`}
                    >
                      {service.active ? "Ativo" : "Pausado"}
                    </span>
                  </div>
                  <label className="control-service-name">
                    Nome do serviço
                    <input
                      value={service.name}
                      maxLength={80}
                      placeholder="Ex.: Cabelo + barba"
                      onChange={(event) =>
                        updateService(service.id, { name: event.target.value })
                      }
                    />
                  </label>
                  <div className="control-service-fields">
                    <label>
                      Duração (min)
                      <input
                        type="number"
                        min="5"
                        max="240"
                        step="5"
                        value={service.duration_minutes}
                        onChange={(event) =>
                          updateService(service.id, {
                            duration_minutes: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label>
                      Preço (R$)
                      <input
                        type="number"
                        min="0"
                        max="20000"
                        step="0.50"
                        value={service.price_value}
                        onChange={(event) =>
                          updateService(service.id, {
                            price_value: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="control-active-toggle">
                      <input
                        type="checkbox"
                        checked={Boolean(service.active)}
                        onChange={(event) =>
                          updateService(service.id, {
                            active: event.target.checked,
                          })
                        }
                      />{" "}
                      Disponível na fila
                    </label>
                  </div>
                </article>
              ))}
              {!serviceItems.length && (
                <p className="empty-list">Nenhum serviço cadastrado.</p>
              )}
            </div>
            <p className="control-note">
              Ao salvar, o novo tempo e nome também atualizam quem ainda está
              aguardando. Atendimentos em andamento e o histórico permanecem
              como foram registrados.
            </p>
            <button
              className="primary-button control-save"
              type="submit"
              disabled={saving || serviceItems.length === 0}
            >
              {saving ? "Salvando…" : "Salvar controles"}
            </button>
            </div>
          </details>
        </form>
      )}
    </main>
  );
}

function LiveWalkInForm({ servicesList, onAdded }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [serviceId, setServiceId] = useState(servicesList[0]?.id ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!servicesList.some((service) => service.id === serviceId))
      setServiceId(servicesList[0]?.id ?? "");
  }, [servicesList, serviceId]);
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      await addWalkIn({ name, phone, serviceId });
      setName("");
      setPhone("");
      await onAdded();
    } catch (saveError) {
      setError(saveError.message || "Não foi possível adicionar à fila.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form className="walkin-form" onSubmit={submit}>
      <h2>
        <UserPlus size={17} /> Adicionar à fila
      </h2>
      <label className="field-label">
        Nome
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
      </label>
      <label className="field-label">
        Telefone (opcional)
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          inputMode="tel"
        />
      </label>
      <div className="service-picker walkin-service-picker">
        <span className="field-label">Escolha o serviço</span>
        <div className="service-list" role="radiogroup" aria-label="Escolha o serviço para a entrada presencial" aria-required="true">
          {servicesList.map((service) => (
            <label
              className={`service-option ${serviceId === service.id ? "selected" : ""}`}
              key={service.id}
            >
              <input
                className="service-option-radio"
                type="radio"
                name="walkin-service"
                value={service.id}
                checked={serviceId === service.id}
                onChange={() => setServiceId(service.id)}
              />
              <span className="service-option-copy">
                <strong>{service.name}</strong>
                <small>{service.duration_minutes} min · {formatMoney(service.price_cents)}</small>
              </span>
              {serviceId === service.id && <Check size={18} aria-hidden="true" />}
            </label>
          ))}
          {!servicesList.length && <p className="service-picker-empty">Cadastre um serviço para adicionar clientes.</p>}
        </div>
      </div>
      <button
        className="primary-button"
        type="submit"
        disabled={!serviceId || saving}
      >
        {saving ? "Adicionando…" : "Adicionar"}
      </button>
      {error && <p className="auth-error form-message">{error}</p>}
    </form>
  );
}

function ConfirmActionButton({
  className,
  disabled,
  title,
  message,
  confirmLabel,
  onConfirm,
  children,
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const dismissOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", dismissOnEscape);
    return () => window.removeEventListener("keydown", dismissOnEscape);
  }, [open]);

  return (
    <>
      <button
        className={className}
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && createPortal(
        <div className="confirmation-backdrop">
          <section
            className="confirmation-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <h2 id={titleId}>{title}</h2>
            <p>{message}</p>
            <div className="confirmation-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setOpen(false)}
              >
                Cancelar
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  setOpen(false);
                  onConfirm();
                }}
              >
                {confirmLabel}
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}

function QueueMoveConfirmation({ move, onCancel, onConfirm }) {
  const titleId = useId();
  if (!move) return null;
  return createPortal(
    <div className="confirmation-backdrop">
      <section
        className="confirmation-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId}>Confirmar movimentação da fila?</h2>
        <p>
          <strong className="queue-move-client">{move.clientName}</strong> será
          movido da posição{" "}
          <strong className="queue-move-from">{move.fromPosition}</strong> para
          a posição <strong className="queue-move-to">{move.toPosition}</strong>.
          As posições dos demais clientes serão ajustadas automaticamente.
        </p>
        <div className="confirmation-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button className="primary-button" type="button" onClick={onConfirm}>
            Confirmar movimentação
          </button>
        </div>
      </section>
    </div>,
    document.body
  );
}

const HISTORY_PAGE_SIZE = 10;

function HistoryPagination({ page, totalPages, totalItems, onPageChange }) {
  if (totalItems <= HISTORY_PAGE_SIZE) return null;
  const firstItem = (page - 1) * HISTORY_PAGE_SIZE + 1;
  const lastItem = Math.min(page * HISTORY_PAGE_SIZE, totalItems);
  return (
    <nav className="history-pagination" aria-label="Paginação do histórico">
      <span>
        Exibindo {firstItem}–{lastItem} de {totalItems}
      </span>
      <div>
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Página anterior"
        >
          Anterior
        </button>
        <strong aria-live="polite">
          Página {page} de {totalPages}
        </strong>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Próxima página"
        >
          Próxima
        </button>
      </div>
    </nav>
  );
}

function LiveAdminDashboard({ add, history, email, onSignOut, signOutError }) {
  const [queue, setQueue] = useState([]);
  const [onlineAlertEnabled, setOnlineAlertEnabled] = useState(
    readOnlineArrivalAlertPreference,
  );
  const [onlineEntryNotice, setOnlineEntryNotice] = useState(null);
  const [servicesList, setServicesList] = useState([]);
  const [payments, setPayments] = useState([]);
  const [clientNameFilter, setClientNameFilter] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [period, setPeriod] = useState("Mês");
  const [dateFrom, setDateFrom] = useState(monthStartValue);
  const [dateTo, setDateTo] = useState(() => toDateInputValue(new Date()));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [draggingEntryId, setDraggingEntryId] = useState(null);
  const [dropTargetEntryId, setDropTargetEntryId] = useState(null);
  const [pendingQueueMove, setPendingQueueMove] = useState(null);
  const knownQueueEntryIdsRef = useRef(null);
  const onlineAlertEnabledRef = useRef(onlineAlertEnabled);
  const onlineEntryNoticeTimerRef = useRef(null);
  const toggleOnlineAlert = async () => {
    const nextEnabled = !onlineAlertEnabledRef.current;
    onlineAlertEnabledRef.current = nextEnabled;
    setOnlineAlertEnabled(nextEnabled);
    try {
      window.localStorage.setItem(onlineArrivalAlertKey, String(nextEnabled));
    } catch {
      // The preference stays active for the current page if storage is unavailable.
    }
    if (nextEnabled) await playOnlineArrivalTone();
  };
  useEffect(() => {
    const syncOnlineAlertPreference = (event) => {
      if (event.key !== onlineArrivalAlertKey) return;
      const enabled = event.newValue === "true";
      onlineAlertEnabledRef.current = enabled;
      setOnlineAlertEnabled(enabled);
    };
    window.addEventListener("storage", syncOnlineAlertPreference);
    return () =>
      window.removeEventListener("storage", syncOnlineAlertPreference);
  }, []);
  const refresh = async () => {
    try {
      const [entries, activeServices, latestPayments] = await Promise.all([
        fetchAdminQueue({ history }),
        fetchActiveServices(),
        fetchAdminPayments(),
      ]);
      setQueue(entries);
      setServicesList(activeServices);
      setPayments(latestPayments);
      setError("");
    } catch (loadError) {
      setError(loadError.message || "Não foi possível consultar o Supabase.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [entries, activeServices, latestPayments] = await Promise.all([
          fetchAdminQueue({ history }),
          fetchActiveServices(),
          fetchAdminPayments(),
        ]);
        if (active) {
          if (!history) {
            const knownIds = knownQueueEntryIdsRef.current;
            if (knownIds === null) {
              knownQueueEntryIdsRef.current = new Set(
                entries.map((entry) => entry.id),
              );
            } else {
              const newOnlineEntry = entries.find(
                (entry) =>
                  entry.entry_type === "online" &&
                  !knownIds.has(entry.id) &&
                  ["waiting", "serving"].includes(entry.status),
              );
              if (newOnlineEntry) {
                const waitingEntries = entries
                  .filter((entry) => entry.status === "waiting")
                  .sort((a, b) => a.position_order - b.position_order);
                const waitingIndex = waitingEntries.findIndex(
                  (entry) => entry.id === newOnlineEntry.id,
                );
                const position =
                  newOnlineEntry.status === "serving"
                    ? "em atendimento"
                    : `na posição ${waitingIndex + (entries.some((entry) => entry.status === "serving") ? 2 : 1)}`;
                setOnlineEntryNotice({
                  id: newOnlineEntry.id,
                  name: newOnlineEntry.client?.name ?? "Novo cliente",
                  position,
                });
                window.clearTimeout(onlineEntryNoticeTimerRef.current);
                onlineEntryNoticeTimerRef.current = window.setTimeout(
                  () => setOnlineEntryNotice(null),
                  9000,
                );
                if (onlineAlertEnabledRef.current) {
                  void playOnlineArrivalTone();
                }
              }
              knownQueueEntryIdsRef.current = new Set([
                ...knownIds,
                ...entries.map((entry) => entry.id),
              ]);
            }
          }
          setQueue(entries);
          setServicesList(activeServices);
          setPayments(latestPayments);
          setError("");
        }
      } catch (loadError) {
        if (active)
          setError(
            loadError.message || "Não foi possível consultar o Supabase."
          );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const unsubscribe = subscribeToPublicQueue(() => {
      void load();
    });
    const interval = window.setInterval(() => {
      void load();
    }, 20000);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(interval);
      window.clearTimeout(onlineEntryNoticeTimerRef.current);
    };
  }, [history]);
  useEffect(() => {
    setHistoryPage(1);
  }, [clientNameFilter, serviceFilter, period, dateFrom, dateTo]);
  const active = queue.find((entry) => entry.status === "serving");
  const waiting = queue.filter((entry) => entry.status === "waiting");
  const perform = async (operation) => {
    setBusy(true);
    setError("");
    try {
      await operation();
      await refresh();
    } catch (actionError) {
      setError(actionError.message || "Não foi possível concluir a operação.");
    } finally {
      setBusy(false);
    }
  };
  const requestEntryMove = (entryId, beforeEntryId) => {
    if (!entryId || entryId === beforeEntryId) return;
    const currentIndex = waiting.findIndex((entry) => entry.id === entryId);
    const beforeIndex = beforeEntryId === null
      ? waiting.length
      : waiting.findIndex((entry) => entry.id === beforeEntryId);
    if (currentIndex < 0 || beforeIndex < 0) return;
    const nextIndex = beforeEntryId === null
      ? waiting.length - 1
      : beforeIndex - (currentIndex < beforeIndex ? 1 : 0);
    if (nextIndex === currentIndex) return;
    const servingOffset = active ? 2 : 1;
    setPendingQueueMove({
      entryId,
      beforeEntryId,
      clientName: waiting[currentIndex].client?.name ?? "Cliente",
      fromPosition: currentIndex + servingOffset,
      toPosition: nextIndex + servingOffset,
    });
  };
  const getQueueDropTargetAtPoint = (clientX, clientY) => {
    const element = document.elementFromPoint(clientX, clientY);
    return {
      row: element?.closest("[data-queue-entry-id]"),
      append: Boolean(element?.closest("[data-queue-append-target]")),
    };
  };
  const beginQueueDrag = (event, entryId) => {
    if (busy || loading || history) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingEntryId(entryId);
    setDropTargetEntryId(entryId);
  };
  const updateQueueDrag = (event) => {
    if (!draggingEntryId) return;
    const { row, append } = getQueueDropTargetAtPoint(
      event.clientX,
      event.clientY
    );
    const targetId = row?.dataset.queueEntryId;
    setDropTargetEntryId(
      targetId &&
        targetId !== draggingEntryId &&
        waiting.some((entry) => entry.id === targetId)
        ? targetId
        : append
          ? "__queue_append__"
          : null
    );
  };
  const finishQueueDrag = (event) => {
    if (!draggingEntryId) return;
    const movingId = draggingEntryId;
    const { row, append } = getQueueDropTargetAtPoint(
      event.clientX,
      event.clientY
    );
    const targetId = row?.dataset.queueEntryId;
    setDraggingEntryId(null);
    setDropTargetEntryId(null);
    if (targetId && targetId !== movingId) {
      requestEntryMove(movingId, targetId);
    } else if (append) {
      requestEntryMove(movingId, null);
    }
  };
  const cancelQueueDrag = () => {
    setDraggingEntryId(null);
    setDropTargetEntryId(null);
  };
  const handleQueueDragKeyDown = (event, entryId) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const index = waiting.findIndex((entry) => entry.id === entryId);
    if (index < 0) return;
    if (event.key === "ArrowUp" && index > 0) {
      requestEntryMove(entryId, waiting[index - 1].id);
    } else if (event.key === "ArrowDown" && index < waiting.length - 1) {
      requestEntryMove(entryId, waiting[index + 2]?.id ?? null);
    }
  };
  if (add) {
    return (
      <main className="page">
        <AdminSubnav />
        <div className="admin-heading">
          <div>
            <span className="overline">ÁREA DO PROPRIETÁRIO · {email}</span>
            <h1>Adicionar à fila</h1>
          </div>
          <button
            type="button"
            className="secondary-button signout-button"
            onClick={onSignOut}
          >
            Sair
          </button>
        </div>
        {error && <div className="auth-error form-message">{error}</div>}
        <section className="panel admin-add-panel">
          <LiveWalkInForm servicesList={servicesList} onAdded={refresh} />
        </section>
        {signOutError && <p className="auth-error">{signOutError}</p>}
      </main>
    );
  }
  if (history) {
    const today = new Date();
    const normalizedClientName = normalizeSearch(clientNameFilter.trim());
    const filtered = queue.filter((entry) => {
      const clientName = normalizeSearch(entry.client?.name);
      const matchesClient =
        !normalizedClientName || clientName.includes(normalizedClientName);
      const matchesService =
        !serviceFilter || entry.service_id === serviceFilter;
      const date = new Date(entry.completed_at || entry.created_at);
      const dateValue = toDateInputValue(date);
      const matchesPeriod =
        period === "Intervalo"
          ? dateFrom <= dateTo && dateValue >= dateFrom && dateValue <= dateTo
          : period === "Dia"
          ? date.toDateString() === today.toDateString()
          : period === "Mês"
          ? date.getMonth() === today.getMonth() &&
            date.getFullYear() === today.getFullYear()
          : date.getFullYear() === today.getFullYear();
      return matchesClient && matchesService && matchesPeriod;
    });
    const historyTotalPages = Math.max(
      1,
      Math.ceil(filtered.length / HISTORY_PAGE_SIZE),
    );
    const currentHistoryPage = Math.min(historyPage, historyTotalPages);
    const paginatedHistory = filtered.slice(
      (currentHistoryPage - 1) * HISTORY_PAGE_SIZE,
      currentHistoryPage * HISTORY_PAGE_SIZE,
    );
    const completed = filtered.filter((entry) => entry.status === "completed");
    const serviceTotal = completed.reduce(
      (sum, entry) => sum + (entry.service_price_cents_snapshot || 0),
      0
    );
    const filteredEntryIds = new Set(filtered.map((entry) => entry.id));
    const paidDeposits = payments
      .filter(
        (payment) =>
          payment.status === "paid" &&
          filteredEntryIds.has(payment.queue_entry_id)
      )
      .reduce((sum, payment) => sum + payment.amount_cents, 0);
    return (
      <main className="page">
        <AdminSubnav />
        <div className="admin-heading">
          <div>
            <span className="overline">ÁREA DO PROPRIETÁRIO · {email}</span>
            <h1>Histórico de atendimentos</h1>
          </div>
          <div className="history-heading-actions">
            <Link to="/demo/historico" className="secondary-button">
              Prévia fictícia · 100 registros
            </Link>
            <button
              type="button"
              className="secondary-button signout-button"
              onClick={onSignOut}
            >
              Sair
            </button>
          </div>
        </div>
        {error && <div className="auth-error form-message">{error}</div>}
        <section className="panel history-panel">
          <div
            className="period-tabs"
            role="tablist"
            aria-label="Período do histórico"
          >
            {["Dia", "Mês", "Ano", "Intervalo"].map((item) => (
              <button
                type="button"
                role="tab"
                aria-selected={period === item}
                className={period === item ? "active" : ""}
                key={item}
                onClick={() => setPeriod(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="date-range-picker">
            <label>
              De
              <input
                type="date"
                value={dateFrom}
                onChange={(event) => {
                  setDateFrom(event.target.value);
                  setPeriod("Intervalo");
                }}
              />
            </label>
            <span>até</span>
            <label>
              Até
              <input
                type="date"
                value={dateTo}
                onChange={(event) => {
                  setDateTo(event.target.value);
                  setPeriod("Intervalo");
                }}
              />
            </label>
          </div>
          <div className="history-filter-grid">
            <label className="field-label">
              Buscar cliente
              <input
                type="search"
                value={clientNameFilter}
                onChange={(event) => setClientNameFilter(event.target.value)}
                placeholder="Digite o nome do cliente"
                autoComplete="off"
              />
            </label>
            <label className="field-label">
              Filtrar por serviço
              <select
                value={serviceFilter}
                onChange={(event) => setServiceFilter(event.target.value)}
              >
                <option value="">Todos os serviços</option>
                {servicesList.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="history-stats">
            <div>
              <span>Cortes realizados</span>
              <strong>{loading ? "…" : completed.length}</strong>
              <small>Atendimentos concluídos ({period.toLowerCase()})</small>
            </div>
            <div>
              <span>Valor dos serviços</span>
              <strong>{loading ? "…" : formatMoney(serviceTotal)}</strong>
              <small>Entradas Pix pagas: {formatMoney(paidDeposits)}</small>
            </div>
          </div>
          <div className="history-table">
            <div className="history-table-head">
              <span>CLIENTE</span>
              <span>SERVIÇO</span>
              <span>DATA</span>
            </div>
            {paginatedHistory.map((entry) => (
              <div className="history-row" key={entry.id}>
                <strong>{entry.client?.name ?? "Cliente"}</strong>
                <span>{entry.service_name_snapshot}</span>
                <span>
                  {entry.completed_at
                    ? new Date(entry.completed_at).toLocaleString("pt-BR")
                    : "—"}
                </span>
              </div>
            ))}
            {!loading && !filtered.length && (
              <p className="empty-list">Nenhum atendimento neste período.</p>
            )}
          </div>
          <HistoryPagination
            page={currentHistoryPage}
            totalPages={historyTotalPages}
            totalItems={filtered.length}
            onPageChange={setHistoryPage}
          />
        </section>
        {signOutError && <p className="auth-error">{signOutError}</p>}
      </main>
    );
  }
  return (
    <main className="page">
      <AdminSubnav />
      <div className="admin-heading">
        <div>
          <span className="overline">ÁREA DO PROPRIETÁRIO · {email}</span>
          <h1>Fila de hoje</h1>
        </div>
        <div className="admin-heading-actions">
          <button
            type="button"
            className={`online-alert-button ${onlineAlertEnabled ? "is-enabled" : ""}`}
            aria-pressed={onlineAlertEnabled}
            onClick={() => void toggleOnlineAlert()}
          >
            {onlineAlertEnabled ? <Bell size={16} /> : <BellOff size={16} />}
            <span>{onlineAlertEnabled ? "Alerta sonoro ativo" : "Ativar alerta sonoro"}</span>
          </button>
          <span className="connection connected">
            <i />
            Supabase conectado
          </span>
          <button
            type="button"
            className="secondary-button signout-button"
            onClick={onSignOut}
          >
            Sair
          </button>
        </div>
      </div>
      {error && <div className="auth-error form-message">{error}</div>}
      {onlineEntryNotice && (
        <div className="online-entry-notice" role="status" aria-live="polite">
          <Bell size={18} aria-hidden="true" />
          <span>
            Nova entrada <strong>ONLINE</strong>: {onlineEntryNotice.name}, {onlineEntryNotice.position}.
          </span>
          <button
            type="button"
            onClick={() => setOnlineEntryNotice(null)}
            aria-label="Dispensar aviso de nova entrada online"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <section className="panel admin-panel owner-queue-panel">
          <div className="current-service admin-current">
            {loading ? (
              <>
                <span className="overline">FILA</span>
                <h2>Carregando dados…</h2>
              </>
            ) : active ? (
              <>
                <span className="overline">EM ATENDIMENTO</span>
                <span className="state-pill">Cortando</span>
                <h2>{active.client?.name}</h2>
                <span className={`entry-origin-tag admin-summary-origin ${active.entry_type === "in_person" ? "is-in-person" : "is-online"}`}>
                  {active.entry_type === "in_person" ? "PRESENCIAL" : "ONLINE"}
                </span>
                <p>
                  {active.service_name_snapshot} ·{" "}
                  {active.service_duration_minutes_snapshot} min
                </p>
                <small className="started-at">
                  {active.started_at
                    ? `Começou às ${formatTime(active.started_at)}`
                    : "Horário de início pendente"}
                </small>
              </>
            ) : (
              <>
                <span className="overline">EM ATENDIMENTO</span>
                <h2>Nenhum atendimento iniciado</h2>
              </>
            )}
          </div>
          <div className={`next-service ${waiting[0] ? "admin-next" : ""}`}>
            <span className="overline">PRÓXIMO DA FILA</span>
            {waiting[0] ? (
              <>
                <h2>{waiting[0].client?.name}</h2>
                <span className={`entry-origin-tag admin-summary-origin ${waiting[0].entry_type === "in_person" ? "is-in-person" : "is-online"}`}>
                  {waiting[0].entry_type === "in_person" ? "PRESENCIAL" : "ONLINE"}
                </span>
                <p>
                  {waiting[0].service_name_snapshot} · posição {active ? 2 : 1}{" "}
                  · {active ? "1 pessoa" : "0 pessoas"} na frente
                </p>
              </>
            ) : (
              <>
                <h2>Nenhum cliente aguardando</h2>
                <p>Os novos clientes aparecerão aqui.</p>
              </>
            )}
          </div>
          <div className="admin-queue">
            <div className="queue-list-heading">
              <h3>CLIENTES NA FILA</h3>
              <span>{waiting.length} aguardando</span>
            </div>
            {waiting.length > 1 && (
              <p className="queue-reorder-hint">
                Segure o ícone e arraste para reorganizar a fila.
              </p>
            )}
            {waiting.map((entry, index) => {
              const peopleAhead = index + (active ? 1 : 0);
              const position = index + (active ? 2 : 1);
              const waitMinutes = getAdminWaitMinutes(queue, index);
              const clientName = entry.client?.name ?? "Cliente";
              const whatsappMessage =
                waitMinutes <= 0
                  ? `Olá, ${clientName}! Aqui é da SC Barber. Sua vez chegou: você está na posição ${position} da fila. Por favor, dirija-se à barbearia.`
                  : `Olá, ${clientName}! Aqui é da SC Barber. A fila foi atualizada: você está na posição ${position}, com aproximadamente ${waitMinutes} minutos de espera. A estimativa pode variar conforme os atendimentos.`;
              const whatsappUrl = buildWhatsAppUrl(
                entry.client?.phone,
                whatsappMessage
              );
              return (
                <div
                  className={`admin-person-row ${
                    index === 0 ? "admin-next-row" : ""
                  }${entry.entry_type === "online" ? " is-online-entry" : ""}${draggingEntryId === entry.id ? " is-dragging" : ""}${
                    dropTargetEntryId === entry.id ? " is-drop-target" : ""
                  }`}
                  key={entry.id}
                  data-queue-entry-id={entry.id}
                >
                  <div className="admin-person-main">
                    <button
                      className="queue-drag-handle"
                      type="button"
                      aria-label={`Reordenar ${clientName} na fila`}
                      aria-keyshortcuts="ArrowUp ArrowDown"
                      title="Segure e arraste para mudar a posição. Use as setas do teclado para mover."
                      disabled={busy || loading || waiting.length < 2}
                      onPointerDown={(event) => beginQueueDrag(event, entry.id)}
                      onPointerMove={updateQueueDrag}
                      onPointerUp={finishQueueDrag}
                      onPointerCancel={cancelQueueDrag}
                      onKeyDown={(event) => handleQueueDragKeyDown(event, entry.id)}
                    >
                      <GripVertical size={18} aria-hidden="true" />
                    </button>
                    <span className="admin-position">
                      {position}
                    </span>
                    <div>
                      <div className="admin-client-name">
                        <strong>{clientName}</strong>
                        <span className={`entry-origin-tag admin-origin-tag ${entry.entry_type === "in_person" ? "is-in-person" : "is-online"}`}>
                          {entry.entry_type === "in_person" ? "PRESENCIAL" : "ONLINE"}
                        </span>
                      </div>
                      <span>
                        {entry.service_name_snapshot}
                      </span>
                      <small>
                        {entry.client?.phone && (
                          <>Telefone: {entry.client.phone} · </>
                        )}
                        {peopleAhead}{" "}
                        {peopleAhead === 1 ? "pessoa" : "pessoas"} na frente
                      </small>
                      {index > 0 && (
                        <button
                          className="queue-priority-button"
                          type="button"
                          title="Mover para a primeira posição entre os clientes aguardando"
                          disabled={busy || loading}
                          onClick={() =>
                            requestEntryMove(entry.id, waiting[0].id)
                          }
                        >
                          <ArrowUp size={13} aria-hidden="true" />
                          <span>Colocar como próximo</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="admin-row-actions">
                    {whatsappUrl ? (
                      <a
                        className="admin-whatsapp-link"
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Abrir WhatsApp para ${clientName}`}
                        title="Abrir mensagem pronta no WhatsApp"
                      >
                        <span className="whatsapp-icon" aria-hidden="true">
                          <MessageCircle size={21} strokeWidth={2.4} />
                          <Phone size={10} strokeWidth={2.6} />
                        </span>
                      </a>
                    ) : (
                      <span
                        className="admin-whatsapp-link is-disabled"
                        title="Cadastre um telefone válido para usar o WhatsApp"
                        aria-label="Telefone inválido para WhatsApp"
                      >
                        <MessageCircle size={16} />
                      </span>
                    )}
                    <ConfirmActionButton
                      className="remove-button"
                      disabled={busy}
                      title="Remover cliente da fila?"
                      message={`${
                        entry.client?.name ?? "Este cliente"
                      } será marcado como cancelado e sairá da fila.`}
                      confirmLabel="Remover cliente"
                      onConfirm={() =>
                        void perform(() => removeQueueEntry(entry.id))
                      }
                    >
                      <X size={15} />
                      <span>Remover</span>
                    </ConfirmActionButton>
                  </div>
                </div>
              );
            })}
            {draggingEntryId && waiting.length > 1 && (
              <div
                className={`queue-append-dropzone${
                  dropTargetEntryId === "__queue_append__" ? " is-drop-target" : ""
                }`}
                data-queue-append-target="true"
              >
                Solte aqui para colocar no fim
              </div>
            )}
            {!waiting.length && !loading && (
              <p className="empty-list">A fila está vazia.</p>
            )}
          </div>
      </section>
        <div className="admin-actions owner-queue-actions">
          <ConfirmActionButton
            className="primary-button"
            disabled={!active || busy}
            title="Finalizar corte?"
            message={
              waiting[0]
                ? `O corte de ${
                    active?.client?.name ?? "cliente atual"
                  } será finalizado e ${
                    waiting[0]?.client?.name
                  } será chamado para o próximo atendimento.`
                : `O corte de ${
                    active?.client?.name ?? "cliente atual"
                  } será finalizado. Não há outro cliente aguardando.`
            }
            confirmLabel="Finalizar corte"
            onConfirm={() =>
              void perform(() => finishCurrentService(active.id))
            }
          >
            {busy ? "Atualizando…" : "Finalizar corte e chamar próximo"}
          </ConfirmActionButton>
        </div>
      <QueueMoveConfirmation
        move={pendingQueueMove}
        onCancel={() => setPendingQueueMove(null)}
        onConfirm={() => {
          const move = pendingQueueMove;
          setPendingQueueMove(null);
          if (move)
            void perform(() =>
              reorderWaitingQueue(move.entryId, move.beforeEntryId)
            );
        }}
      />
      {signOutError && <p className="auth-error">{signOutError}</p>}
    </main>
  );
}

function AddWalkIn({ onAdd }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [service, setService] = useState(services[2].name);
  const submit = (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    onAdd({
      name: name.trim(),
      phone: phone.replace(/\D/g, ""),
      service,
      source: "Presencial",
    });
    setName("");
    setPhone("");
  };
  return (
    <form className="walkin-form" onSubmit={submit}>
      <h2>
        <UserPlus size={17} /> Adicionar à fila
      </h2>
      <label className="field-label">
        Nome
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nome do cliente"
          required
        />
      </label>
      <label className="field-label">
        Telefone (opcional)
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="(71) 99999-9999"
          inputMode="tel"
        />
      </label>
      <div className="service-picker walkin-service-picker">
        <span className="field-label">Escolha o serviço</span>
        <div
          className="service-list"
          role="radiogroup"
          aria-label="Escolha o serviço para a entrada presencial"
          aria-required="true"
        >
          {services.map((item) => (
            <label
              className={`service-option ${service === item.name ? "selected" : ""}`}
              key={item.name}
            >
              <input
                className="service-option-radio"
                type="radio"
                name="demo-walkin-service"
                value={item.name}
                checked={service === item.name}
                onChange={() => setService(item.name)}
              />
              <span className="service-option-copy">
                <strong>{item.name}</strong>
                <small>{item.duration} min</small>
              </span>
              {service === item.name && <Check size={18} aria-hidden="true" />}
            </label>
          ))}
        </div>
      </div>
      <div className="walkin-free">
        Entrada presencial <strong>R$ 0,00</strong>
      </div>
      <button className="primary-button" type="submit">
        Adicionar
      </button>
    </form>
  );
}

function AdminDemo() {
  const {
    queue,
    finishCurrent,
    removeCustomer,
    addCustomer,
    completed,
    notice,
    notifications,
  } = useQueue();
  const active = queue.find((person) => person.status === "cutting");
  const waiting = queue.filter((person) => person.status === "waiting");
  const next = waiting[0];
  return (
    <main className="page">
      <DemoLabel />
      <AdminSubnav demo />
      <div className="admin-heading">
        <div>
          <span className="overline">PAINEL DO BARBEIRO • DEMONSTRAÇÃO</span>
          <h1>Fila de hoje</h1>
        </div>
        <Link to="/admin" className="back-link">
          <ShieldCheck size={15} /> Acesso proprietário
        </Link>
      </div>
      <div className="admin-layout">
        <section className="panel admin-panel">
          <div className="current-service admin-current">
            <span className="overline">EM ATENDIMENTO</span>
            <span className="state-pill">{active ? "Cortando" : "Parado"}</span>
            {active ? (
              <>
                <h2>{active.name}</h2>
                <p>
                  {active.service} · {active.duration} min
                </p>
                <small className="started-at">
                  Começou às {formatTime(active.startedAt)}
                </small>
              </>
            ) : (
              <>
                <h2>Nenhum atendimento iniciado</h2>
                <p>Não há cliente sendo atendido agora.</p>
              </>
            )}
          </div>
          <div className={`next-service ${next ? "admin-next" : ""}`}>
            <span className="overline">PRÓXIMO DA FILA</span>
            {next ? (
              <>
                <h2>{next.name}</h2>
                <p>{next.service} · Posição 2 · 1 pessoa na frente</p>
              </>
            ) : (
              <>
                <h2>Nenhum cliente aguardando</h2>
                <p>Adicione alguém para continuar a demonstração.</p>
              </>
            )}
          </div>
          <div className="admin-queue">
            <div className="queue-list-heading">
              <h3>CLIENTES NA FILA</h3>
              <span>{waiting.length} aguardando</span>
            </div>
            {waiting.map((person, index) => (
              <div
                className={`admin-person-row ${
                  index === 0 ? "admin-next-row" : ""
                }`}
                key={person.id}
              >
                <div className="admin-person-main">
                  <span className="admin-position">{index + 2}</span>
                  <div>
                    <strong>
                      {person.name}
                      {index === 0 && <span className="next-tag">PRÓXIMO</span>}
                    </strong>
                    <span>
                      {person.service} · Entrada {person.source.toLowerCase()}
                    </span>
                    <small>
                      {index + 1} {index === 0 ? "pessoa" : "pessoas"} na frente
                      ·{" "}
                      {formatWait(getWaitMinutes(queue, queue.indexOf(person)))}
                    </small>
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    className="whatsapp-button"
                    type="button"
                    title="WhatsApp será conectado na próxima etapa"
                  >
                    WhatsApp
                  </button>
                  <ConfirmActionButton
                    className="remove-button"
                    title="Remover cliente da fila?"
                    message={`Confirme a remoção de ${person.name} da fila.`}
                    confirmLabel="Confirmar remoção"
                    onConfirm={() => removeCustomer(person.id)}
                  >
                    <X size={15} />
                    <span>Remover</span>
                  </ConfirmActionButton>
                </div>
              </div>
            ))}
            {waiting.length === 0 && (
              <p className="empty-list">A fila está vazia.</p>
            )}
          </div>
          <div className="admin-actions">
            <ConfirmActionButton
              className="primary-button"
              disabled={!active}
              title="Finalizar corte?"
              message={
                next
                  ? `Finalizar o corte de ${active.name} e chamar ${next.name} para o próximo atendimento?`
                  : `Finalizar o corte de ${active.name}? Não há próximo cliente na fila.`
              }
              confirmLabel="Confirmar finalização"
              onConfirm={finishCurrent}
            >
              Finalizar corte e chamar próximo
            </ConfirmActionButton>
          </div>
          {notice && (
            <div className="notice-bar admin-notice">
              <Check size={15} />
              {notice}
            </div>
          )}
          {notifications.length > 0 && (
            <div className="notification-log">
              <h3>NOTIFICAÇÕES DA ÚLTIMA FINALIZAÇÃO</h3>
              {notifications.map((item) => (
                <div className="notification-row" key={item.id}>
                  <span>{item.name}</span>
                  <p>{item.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
        <aside className="panel admin-side">
          <AddWalkIn onAdd={addCustomer} />
          <div className="demo-note">
            Nesta prévia, os dados ficam apenas no navegador. O painel real
            exigirá login do proprietário.
          </div>
        </aside>
      </div>
    </main>
  );
}

function HistoryPage() {
  const { completed } = useQueue();
  const [period, setPeriod] = useState("Mês");
  const [dateFrom, setDateFrom] = useState(monthStartValue);
  const [dateTo, setDateTo] = useState(() => toDateInputValue(new Date()));
  const [service, setService] = useState("");
  const [clientNameFilter, setClientNameFilter] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  useEffect(() => {
    setHistoryPage(1);
  }, [period, dateFrom, dateTo, service, clientNameFilter]);
  const normalizedClientName = normalizeSearch(clientNameFilter.trim());
  const today = new Date();
  const filtered = completed.filter((item) => {
    const matchesClient =
      !normalizedClientName ||
      normalizeSearch(item.name).includes(normalizedClientName);
    const date = new Date(item.createdAt || Date.now());
    const dateValue = toDateInputValue(date);
    const matchesPeriod =
      period === "Intervalo"
        ? dateFrom <= dateTo && dateValue >= dateFrom && dateValue <= dateTo
        : period === "Dia"
        ? date.toDateString() === today.toDateString()
        : period === "Mês"
        ? date.getMonth() === today.getMonth() &&
          date.getFullYear() === today.getFullYear()
        : date.getFullYear() === today.getFullYear();
    return (
      matchesClient &&
      (!service || item.service === service) &&
      matchesPeriod
    );
  });
  const historyTotalPages = Math.max(
    1,
    Math.ceil(filtered.length / HISTORY_PAGE_SIZE),
  );
  const currentHistoryPage = Math.min(historyPage, historyTotalPages);
  const paginatedHistory = filtered.slice(
    (currentHistoryPage - 1) * HISTORY_PAGE_SIZE,
    currentHistoryPage * HISTORY_PAGE_SIZE,
  );
  const totalAmount = filtered.reduce(
    (sum, item) => sum + (item.amountCents || 0),
    0
  );
  return (
    <main className="page">
      <DemoLabel />
      <AdminSubnav demo />
      <div className="admin-heading">
        <div>
          <span className="overline">PAINEL DO BARBEIRO • DEMONSTRAÇÃO</span>
          <h1>Histórico de atendimentos</h1>
        </div>
        <Link to="/demo/admin" className="back-link">
          <ArrowLeft size={15} /> Voltar
        </Link>
      </div>
      <section className="panel history-panel">
        <div
          className="period-tabs"
          role="tablist"
          aria-label="Período do histórico"
        >
          {["Dia", "Mês", "Ano", "Intervalo"].map((item) => (
            <button
              type="button"
              role="tab"
              aria-selected={period === item}
              className={period === item ? "active" : ""}
              key={item}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="date-range-picker">
          <label>
            De
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPeriod("Intervalo");
              }}
            />
          </label>
          <span>até</span>
          <label>
            Até
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPeriod("Intervalo");
              }}
            />
          </label>
        </div>
        <div className="history-filter-grid">
          <label className="field-label">
            Buscar cliente
            <input
              type="search"
              value={clientNameFilter}
              onChange={(event) => setClientNameFilter(event.target.value)}
              placeholder="Digite o nome do cliente"
              autoComplete="off"
            />
          </label>
          <label className="field-label">
            Filtrar por serviço
            <select
              value={service}
              onChange={(event) => setService(event.target.value)}
            >
              <option value="">Todos os serviços</option>
              {services.map((item) => (
                <option key={item.name}>{item.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="history-stats">
          <div>
            <span>Cortes realizados</span>
            <strong>{filtered.length}</strong>
            <small>Atendimentos concluídos ({period.toLowerCase()})</small>
          </div>
          <div>
            <span>Valor dos serviços</span>
            <strong>{formatMoney(totalAmount)}</strong>
            <small>Total dos valores fictícios exibidos</small>
          </div>
        </div>
        <div className="history-table demo-history-table">
          <div className="history-table-head">
            <span>CLIENTE</span>
            <span>SERVIÇO</span>
            <span>DATA</span>
            <span>VALOR</span>
          </div>
          {paginatedHistory.map((item) => (
            <div className="history-row" key={item.id}>
              <strong>{item.name}</strong>
              <span>{item.service}</span>
              <span>{item.date}</span>
              <strong>{formatMoney(item.amountCents || 0)}</strong>
            </div>
          ))}
          {filtered.length === 0 && (
            <p className="empty-list">Nenhum atendimento neste filtro.</p>
          )}
        </div>
        <HistoryPagination
          page={currentHistoryPage}
          totalPages={historyTotalPages}
          totalItems={filtered.length}
          onPageChange={setHistoryPage}
        />
        <div className="history-empty">
          Dados fictícios para visualização. São registros de demonstração, sem
          relação com atendimentos reais.
        </div>
      </section>
    </main>
  );
}

export default function App() {
  const [queue, setQueue] = useState(demoQueue);
  const [completed, setCompleted] = useState(demoHistory);
  const [notifications, setNotifications] = useState([]);
  const [notice, setNotice] = useState("");
  const addCustomer = (customer) => {
    const service =
      services.find((item) => item.name === customer.service) || services[2];
    setQueue((items) => [
      ...items,
      {
        ...customer,
        id: Date.now(),
        duration: service.duration,
        status: "waiting",
      },
    ]);
    setNotice(`${customer.name} entrou na fila de demonstração.`);
    window.setTimeout(() => setNotice(""), 3500);
  };
  const removeCustomer = (customerId) => {
    const removed = queue.find((person) => person.id === customerId);
    setQueue((items) => items.filter((person) => person.id !== customerId));
    if (removed) {
      setNotice(
        `${removed.name} foi removido da fila. As posições foram recalculadas.`
      );
      window.setTimeout(() => setNotice(""), 3500);
    }
  };
  const finishCurrent = () => {
    const current = queue.find((person) => person.status === "cutting");
    if (!current) return;
    const remaining = queue.filter((person) => person.id !== current.id);
    const now = Date.now();
    if (remaining[0])
      remaining[0] = { ...remaining[0], status: "cutting", startedAt: now };
    const alerts = remaining.map((person, index) => {
      const wait = getWaitMinutes(remaining, index, now);
      const ahead = index;
      const position = index + 1;
      const message =
        index === 0
          ? `É sua vez! Você está na posição #${position}, com ${ahead} pessoas na frente. Dirija-se à barbearia.`
          : `Você está na posição #${position}, com ${ahead} ${
              ahead === 1 ? "pessoa" : "pessoas"
            } na frente. Espera aproximada: ${formatWait(wait)}.`;
      return {
        id: `notice-${now}-${person.id}`,
        name: person.name,
        position,
        ahead,
        wait,
        message,
      };
    });
    setQueue(remaining);
    setCompleted((history) => [
      {
        id: `done-${Date.now()}`,
        name: current.name,
        service: current.service,
        date: "Agora (demonstração)",
        createdAt: Date.now(),
        amountCents: 2000,
      },
      ...history,
    ]);
    setNotifications(alerts);
    setNotice(
      remaining[0]
        ? `Corte finalizado. ${remaining[0].name} está cortando agora.`
        : "Corte finalizado. A fila está vazia."
    );
    window.setTimeout(() => setNotice(""), 4000);
  };
  const value = useMemo(
    () => ({
      queue,
      completed,
      notifications,
      notice,
      addCustomer,
      removeCustomer,
      finishCurrent,
    }),
    [queue, completed, notifications, notice]
  );
  return (
    <QueueContext.Provider value={value}>
      <div className="app-shell">
        <Header />
        <Routes>
          <Route path="/" element={<LobbyPage />} />
          <Route path="/fila" element={<QueuePage />} />
          <Route path="/entrar-na-fila" element={<JoinQueue />} />
          <Route path="/admin" element={<AdminArea />} />
          <Route path="/admin/adicionar" element={<AdminArea add />} />
          <Route path="/admin/dashboard" element={<AdminArea dashboard />} />
          <Route path="/admin/historico" element={<AdminArea history />} />
          <Route path="/admin/controle" element={<AdminArea control />} />
          <Route path="/demo/admin" element={<AdminDemo />} />
          <Route path="/demo/historico" element={<HistoryPage />} />
          <Route path="*" element={<LobbyPage />} />
        </Routes>
      </div>
    </QueueContext.Provider>
  );
}
