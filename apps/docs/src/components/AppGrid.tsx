import styles from "./AppGrid.module.css";

interface App {
  name: string;
  note: string;
}

interface Group {
  name: string;
  tag?: string;
  apps: App[];
}

export default function AppGrid({ groups }: { groups: Group[] }) {
  return (
    <div className={styles.appgrid}>
      {groups.map((g) => (
        <section className={styles.grp} key={g.name}>
          <header>
            <h3>{g.name}</h3>
            {g.tag && <span className={styles.tag}>{g.tag}</span>}
          </header>
          <div className={styles.apps}>
            {g.apps.map((a) => (
              <div className={styles.app} key={a.name}>
                <strong>{a.name}</strong>
                <span>{a.note}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
