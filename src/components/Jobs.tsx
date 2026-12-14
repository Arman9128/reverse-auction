import { useState } from 'react';
import { DEPTS, JOBS, type Dept, type Job } from '../data/jobs';
import { t, tMaybe } from '../i18n';
import type { Go } from '../nav';
import { money } from '../utils';
import { I, type IconName } from './Icon';
import { NotFound } from './NotFound';
import { toast } from './ui';

const DEPT_ICONS: Record<Dept, IconName> = { business: 'deal', dev: 'dev', design: 'idea', data: 'chart', support: 'users' };

/** Text of a job by field: jobs.list.<id>.<field>. */
const jt = (job: Job, field: string) => tMaybe(`jobs.list.${job.id}.${field}`) ?? '';
const salary = (job: Job) => t('jobs.salary', { from: money(job.salary[0]), to: money(job.salary[1]) });
const places = (job: Job) => job.places.map((p) => t(`jobs.place.${p}`)).join(' · ');

export function JobsPage({ jobId, go }: { jobId?: string; go: Go }) {
  const job = jobId ? JOBS.find((j) => j.id === jobId) : undefined;
  if (jobId === 'open') {
    // "No suitable position": an open application.
    return (
      <div className="ra-page ra-jobs">
        <button className="ra-back" onClick={() => go({ page: 'jobs' })}>
          <I name="back" /> {t('jobs.all')}
        </button>
        <div className="ra-jobdetail">
          <header>
            <div className="ra-eyebrow">
              <I name="jobs" /> {t('jobs.eyebrow')}
            </div>
            <h1 className="ra-jobdetail__title">{t('jobs.noFitTitle')}</h1>
            <p className="ra-jobdetail__lead">{t('jobs.noFitText')}</p>
          </header>
          <ApplyForm jobId="open" />
        </div>
      </div>
    );
  }
  if (jobId && !job) {
    return (
      <NotFound go={go} title={t('jobs.notFound')} text={t('jobs.notFoundText')} back={{ label: t('jobs.all'), view: { page: 'jobs' } }} />
    );
  }
  return job ? <JobDetail job={job} go={go} /> : <JobList go={go} />;
}

function JobList({ go }: { go: Go }) {
  const [dept, setDept] = useState<Dept | ''>('');
  const list = JOBS.filter((j) => !dept || j.dept === dept);
  return (
    <div className="ra-page ra-jobs">
      <header className="ra-pagehero">
        <div className="ra-eyebrow">
          <I name="jobs" /> {t('jobs.eyebrow')}
        </div>
        <h1>{t('jobs.title')}</h1>
        <p>{t('jobs.lead')}</p>
        <div className="ra-pagehero__facts">
          <span>
            <b className="ra-mono">{JOBS.length}</b> {t('jobs.openCount', { count: JOBS.length })}
          </span>
          <span>
            <I name="place" /> {t('jobs.offices')}
          </span>
        </div>
      </header>

      <div className="ra-cats">
        <button className={!dept ? 'is-on' : ''} onClick={() => setDept('')}>
          {t('common.all')}
        </button>
        {DEPTS.filter((d) => JOBS.some((j) => j.dept === d)).map((d) => (
          <button key={d} className={dept === d ? 'is-on' : ''} onClick={() => setDept(d)}>
            <I name={DEPT_ICONS[d]} /> {t(`jobs.dept.${d}`)}
          </button>
        ))}
      </div>

      <div className="ra-joblist">
        {list.map((job) => (
          <button key={job.id} className="ra-jobcard" onClick={() => go({ page: 'jobs', jobId: job.id })}>
            <span className="ra-jobcard__icon">
              <I name={DEPT_ICONS[job.dept]} />
            </span>
            <span className="ra-jobcard__main">
              <span className="ra-jobcard__top">
                <span className="ra-muted ra-small">{t(`jobs.dept.${job.dept}`)}</span>
                {job.hot && <span className="ra-pill ra-pill--hot">{t('jobs.hot')}</span>}
              </span>
              <b className="ra-jobcard__title">{jt(job, 'title')}</b>
              <span className="ra-muted">{jt(job, 'summary')}</span>
              <span className="ra-jobcard__meta">
                <span>
                  <I name="place" /> {places(job)}
                </span>
                <span className="ra-good">
                  <I name="money" /> {salary(job)}
                </span>
              </span>
            </span>
            <I name="next" className="ra-jobcard__go" />
          </button>
        ))}
      </div>

      <Benefits />

      <section className="ra-box ra-jobs__open">
        <div>
          <h2 className="ra-h3">{t('jobs.noFitTitle')}</h2>
          <p className="ra-muted">{t('jobs.noFitText')}</p>
        </div>
        <button className="ra-btn ra-btn--ghost" onClick={() => go({ page: 'jobs', jobId: 'open' })}>
          <I name="send" /> {t('jobs.noFitButton')}
        </button>
      </section>
    </div>
  );
}

function Benefits() {
  const items: [IconName, string][] = [
    ['place', 'benefit1'],
    ['money', 'benefit2'],
    ['rating', 'benefit3'],
    ['idea', 'benefit4'],
  ];
  return (
    <section className="ra-box">
      <h2 className="ra-h3">{t('jobs.benefitsTitle')}</h2>
      <ul className="ra-benefits">
        {items.map(([icon, key]) => (
          <li key={key}>
            <I name={icon} />
            <span>{t(`jobs.${key}` as 'jobs.benefit1')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function JobDetail({ job, go }: { job: Job; go: Go }) {
  return (
    <div className="ra-page ra-jobs">
      <button className="ra-back" onClick={() => go({ page: 'jobs' })}>
        <I name="back" /> {t('jobs.all')}
      </button>
      <div className="ra-jobdetail">
        <article className="ra-stack">
          <header>
            <div className="ra-eyebrow">
              <I name={DEPT_ICONS[job.dept]} /> {t(`jobs.dept.${job.dept}`)}
            </div>
            <h1 className="ra-jobdetail__title">{jt(job, 'title')}</h1>
            <div className="ra-jobcard__meta">
              <span>
                <I name="place" /> {places(job)}
              </span>
              <span className="ra-good">
                <I name="money" /> {salary(job)}
              </span>
              <span>
                <I name="clock" /> {t('jobs.fullTime')}
              </span>
            </div>
          </header>
          <p className="ra-jobdetail__lead">{jt(job, 'summary')}</p>
          <section className="ra-box">
            <h2 className="ra-h3">{t('jobs.tasks')}</h2>
            <ul className="ra-checklist">
              {['task1', 'task2', 'task3'].map((k) => (
                <li key={k}>
                  <I name="ok" /> {jt(job, k)}
                </li>
              ))}
            </ul>
          </section>
          <section className="ra-box">
            <h2 className="ra-h3">{t('jobs.reqs')}</h2>
            <ul className="ra-checklist">
              {['req1', 'req2', 'req3'].map((k) => (
                <li key={k}>
                  <I name="target" /> {jt(job, k)}
                </li>
              ))}
            </ul>
          </section>
          <Benefits />
        </article>
        <ApplyForm jobId={job.id} />
      </div>
    </div>
  );
}

/** Demo application form: the application is kept in this browser only. */
function ApplyForm({ jobId }: { jobId: string }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <aside className="ra-action ra-action--ok ra-apply">
        <div className="ra-action__title">
          <I name="ok" /> {t('jobs.sentTitle')}
        </div>
        <p>{t('jobs.sentText', { name: name.trim() })}</p>
        <p className="ra-muted ra-small">{t('jobs.demoNote')}</p>
      </aside>
    );
  }
  return (
    <form
      className="ra-action ra-action--accent ra-apply"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim().length < 2 || contact.trim().length < 3) {
          toast(t('jobs.fillIn'), 'error');
          return;
        }
        try {
          const key = 'reverse-auction-demo:applications';
          const list = JSON.parse(localStorage.getItem(key) ?? '[]');
          list.push({ job: jobId, name: name.trim(), contact: contact.trim(), link: link.trim(), note: note.trim(), ts: Date.now() });
          localStorage.setItem(key, JSON.stringify(list));
        } catch {
          /* storage may be unavailable — the demo still shows the confirmation */
        }
        setSent(true);
      }}
    >
      <div className="ra-action__title">
        <I name="send" /> {t('jobs.applyTitle')}
      </div>
      <label className="ra-field">
        <span>{t('jobs.fieldName')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>
      <label className="ra-field">
        <span>{t('jobs.fieldContact')}</span>
        <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="name@mail.com / @telegram" />
      </label>
      <label className="ra-field">
        <span>{t('jobs.fieldLink')}</span>
        <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" inputMode="url" />
      </label>
      <label className="ra-field">
        <span>{t('jobs.fieldNote')}</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
      </label>
      <button className="ra-btn ra-btn--primary ra-btn--lg ra-btn--block">
        <I name="send" /> {t('jobs.send')}
      </button>
      <p className="ra-muted ra-small">{t('jobs.demoNote')}</p>
    </form>
  );
}
