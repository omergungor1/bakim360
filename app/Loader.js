import styles from "./Loader.module.css";

function MaintenanceBot() {
  return (
    <svg
      className={styles.bot}
      viewBox="0 0 240 196"
      fill="none"
      aria-hidden="true"
    >
      <ellipse
        className={styles.shadow}
        cx="120"
        cy="181"
        rx="42"
        ry="5"
        fill="#cbdde4"
      />
      <g className={styles.glints} fill="#15aa9b">
        <path d="M39 60Q40 70 49 71Q40 72 39 82Q38 72 29 71Q38 70 39 60Z" />
        <path d="M186 22Q187 30 194 31Q187 32 186 40Q185 32 178 31Q185 30 186 22Z" />
        <circle cx="57" cy="36" r="2.6" />
        <circle cx="204" cy="148" r="2.6" />
      </g>
      <g
        className={styles.float}
        stroke="#112f45"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Gövde ve eklemler */}
        <rect x="98" y="141" width="44" height="17" rx="8" fill="#365369" />
        <path d="M109 151h22" stroke="#83eee0" />
        <path d="M88 120 71 133m80-11 19 4" strokeWidth="15" />
        <g transform="rotate(28 72 134)">
          <rect x="60" y="118" width="23" height="32" rx="11" fill="#fff" />
          <path d="M61 137h21v2a10.5 10.5 0 0 1-21 0Z" fill="#15b5a4" />
        </g>
        <path
          d="M81 113Q81 105 91 105H149Q159 105 159 113L153 137Q150 148 134 148H106Q90 148 87 137Z"
          fill="#0e978f"
        />
        <path
          d="M87 111H153L148 130Q145 140 132 140H108Q95 140 92 130Z"
          fill="#2cc8b5"
          stroke="none"
        />
        <path d="M110 125h20" strokeWidth="10" />
        <path d="M110 125h5" stroke="#a0ffec" strokeWidth="4" />
        <g className={styles.tool}>
          <path d="M165 118l16-8" strokeWidth="14" />
          <g transform="rotate(19 185 116)">
            <path
              d="M179 92a17 17 0 0 1-2-30l1 15 8 4 8-5-1-15a17 17 0 0 1-2 31v41a6 6 0 0 1-12 0Z"
              fill="#a9bfcd"
            />
            <path
              d="M181 95v35m15-54q1 7-6 11"
              stroke="#f4fcff"
              strokeWidth="3"
            />
          </g>
          <rect x="168" y="104" width="28" height="25" rx="11" fill="#fff" />
          <path d="M175 110h11" stroke="#b1cbd5" />
        </g>
        <g className={styles.head}>
          <path d="M120 45V24" strokeWidth="6" />
          <circle cx="120" cy="20" r="7" fill="#ffbb58" />
          <path d="M118 18h1" stroke="#fff4c8" strokeWidth="3" />
          <rect x="54" y="64" width="132" height="32" rx="10" fill="#10af9f" />
          <rect x="64" y="38" width="112" height="76" rx="29" fill="#c1d8e1" />
          <rect
            x="66"
            y="40"
            width="108"
            height="67"
            rx="27"
            stroke="none"
            fill="#fff"
          />
          <path d="M109 40h22l-2 7h-18Z" fill="#12ab9e" stroke="none" />
          <rect x="75" y="53" width="90" height="49" rx="20" fill="#112f45" />
          <path d="M83 70Q86 60 98 60h15" stroke="#35546b" strokeWidth="4" />
          <g className={styles.eyes} fill="#72f5d8" stroke="none">
            <rect x="96" y="68" width="9" height="16" rx="4.5" />
            <rect x="135" y="68" width="9" height="16" rx="4.5" />
          </g>
          <path d="M114 85q6 7 12 0" stroke="#72f5d8" strokeWidth="3" />
        </g>
      </g>
    </svg>
  );
}

export default function Loader({ label }) {
  return (
    <div role="status" className={label ? styles.compact : styles.splash}>
      <MaintenanceBot />
      {label ? (
        <p>{label}</p>
      ) : (
        <div className={styles.name}>
          Bakım <span>360</span>
          <span className="sr-only"> yükleniyor…</span>
        </div>
      )}
      <div aria-hidden="true" className={styles.meter}>
        <span />
      </div>
    </div>
  );
}
