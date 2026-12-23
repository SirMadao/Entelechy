/** Electronics: each build with its stage, photos, what happened and what to try next. */
import { useRef, useState, type ReactNode } from "react";
import { levelOf, MAX_NOTE, MAX_TITLE, skillTrack, STAGES, type SkillData, type Stage } from "../../../shared/src/skills";
import { media, savePhoto, type Photo } from "../db/media";
import { deleteSkill, saveSkill } from "../db/skills";
import { db } from "../state";
import { useNamePage } from "./pageTitle";
import { Art, Aside, dayOf, FirstTime, FormDialog, Hero, hrefs, Panel, plural, SkillBar, StartButton, taskOf, useBlobUrl, useMedia, type Sk } from "./SkillsParts";
import { NotebookPanel } from "./SkillsNotebook";

type Project = SkillData["projects"][number];
const STAGE_NAMES: Record<Stage, string> = { planning: "Planning", building: "Building", testing: "Testing", passed: "Test passed" };

export function ElectronicsPage({ sk, q }: { sk: Sk; q: URLSearchParams }) {
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const photos = useMedia().filter((m): m is Photo => m.kind === "photo");
  const track = skillTrack(sk.tracks, "electronics");
  const current = sk.projects.find((p) => p.stage !== "passed"), done = sk.projects.find((p) => p.stage === "passed");
  const others = sk.projects.filter((p) => p !== current && p !== done);
  const opened = sk.projects.find((p) => p.id === q.get("project"));
  const dialog = editing && <ProjectDialog sk={sk} project={editing === "new" ? null : editing} onClose={() => setEditing(null)} />;
  if (opened) return <>
    <div className="sk-bar"><a className="button" href={hrefs.skill("electronics")}>Back to electronics</a><button onClick={() => setEditing(opened)}>Update project</button></div>
    <ProjectLog sk={sk} project={opened} photos={photos.filter((p) => p.owner === opened.id)} />{dialog}
  </>;
  return <>
    <SkillBar skill="electronics" name="Electronics" />
    {!sk.projects.length ? <>
      <Hero skill="electronics" cap={track ? `Level ${String(levelOf(track, sk.today).level).padStart(2, "0")}` : "First session"} title="Start your first build."
        acts={<><button className="primary" onClick={() => setEditing("new")}>Create project</button><button onClick={() => sk.start("electronics")}>{`Start ${sk.minutesFor("electronics")} min practice`}</button></>}>
        Use your kit or a simulator. Give the build a name and add a photo whenever you’re ready.</Hero>
      <FirstTime sk={sk} skill="electronics" kit="Starter kit or simulator" track={[["Each test", "Write what happened, even when it didn’t work."], ["Project photos", "Add a photo or simulator screenshot to compare changes as you build."]]} />
    </> : <div className="sk-pair">
      {current ? <Card title="Current project" project={current} photo={photos.find((p) => p.owner === current.id)} next="Next test">
        <StartButton sk={sk} skill="electronics" what="session" /><PhotoButton sk={sk} owner={current.id} /><button onClick={() => setEditing(current)}>Update project</button><a href={hrefs.project(current.id)}>Open project log</a>
      </Card> : <Panel title="Current project"><h3>No build on the bench.</h3><p className="muted">{taskOf(sk.tracks, "electronics", sk.today).task}</p><div className="acts"><button className="primary" onClick={() => setEditing("new")}>Create project</button></div></Panel>}
      {done ? <Card title="Completed project" project={done} photo={photos.find((p) => p.owner === done.id)} next="What I learnt">
        <a className="button" href={hrefs.project(done.id)}>Open project log</a><button onClick={() => setEditing("new")}>Create project</button>
      </Card> : <Panel title="Completed projects" side="None yet"><h3>Your first finished build goes here.</h3><p className="muted">Set a project’s stage to Test passed when it works.</p><div className="acts"><button onClick={() => setEditing("new")}>Create another project</button></div></Panel>}
    </div>}
    {others.length > 0 && <Panel title="Other projects" side={String(others.length)}><ul className="sk-list">{others.map((p) => <li key={p.id}><div><strong>{p.title}</strong><small>{STAGE_NAMES[p.stage]} · {dayOf(p.savedAt)}</small></div><a className="button" aria-label={`Open ${p.title}`} href={hrefs.project(p.id)}>Open project log</a></li>)}</ul></Panel>}
    <NotebookPanel sk={sk} skill="electronics" />
    {dialog}
  </>;
}

const PhotoView = ({ photo, title }: { photo: Photo; title: string }) => { const url = useBlobUrl(photo.blob); return url ? <img src={url} alt={`${title}, ${dayOf(photo.at)}`} /> : null; };

function Card({ title, project, photo, next, children }: { title: string; project: Project; photo: Photo | undefined; next: string; children: ReactNode }) {
  return <Panel title={title} side={project.step === null ? dayOf(project.savedAt) : `Step ${project.step + 1}`} className="sk-project">
    <div className="sk-photo">{photo ? <PhotoView photo={photo} title={project.title} /> : <><Art skill="electronics" /><small>No photo on this device yet</small></>}</div>
    <p className="sk-cap">{STAGE_NAMES[project.stage]}</p><h3 className="big">{project.title}</h3>
    {project.outcome && <p className="sk-lead">{project.outcome}</p>}
    {project.next && <Aside title={next}><p>{project.next}</p></Aside>}
    <div className="acts">{children}</div>
  </Panel>;
}

function PhotoButton({ sk, owner }: { sk: Sk; owner: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return <><button disabled={busy} onClick={() => input.current?.click()}>{busy ? "Adding photo" : "Add project photo"}</button>
    <input ref={input} hidden type="file" accept="image/*" aria-label="Project photo" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusy(true); void sk.run(() => savePhoto(owner, file)).then(() => setBusy(false)); }} /></>;
}

function ProjectLog({ sk, project, photos }: { sk: Sk; project: Project; photos: Photo[] }) {
  useNamePage("Project log");
  return <>
    <Panel title="Project log" side={STAGE_NAMES[project.stage]}><h3 className="big">{project.title}</h3>
      <ul className="sk-log">{project.log.map((v, i) => <li key={v.at + "-" + i}><div><strong>{dayOf(v.at)}</strong><small>{STAGE_NAMES[v.stage]}</small></div><div>{v.outcome && <p>{v.outcome}</p>}{v.next && <p className="muted">{v.stage === "passed" ? "Learnt" : "Next"}: {v.next}</p>}{!v.outcome && !v.next && <p className="muted">{i === project.log.length - 1 ? "Project created." : "Details changed."}</p>}</div></li>)}</ul></Panel>
    <Panel title="Photos" side={plural(photos.length, "photo")}>
      {photos.length > 0 && <ul className="sk-photos">{photos.map((p) => <li key={p.id}><PhotoView photo={p} title={project.title} /><span className="mono">{dayOf(p.at)}</span><button className="sk-x" aria-label={`Delete the photo from ${dayOf(p.at)}`} onClick={() => { if (window.confirm("Delete this photo? It is only on this device, so it can’t be brought back.")) void media.items.delete(p.id); }}>Delete</button></li>)}</ul>}
      <div className="acts"><PhotoButton sk={sk} owner={project.id} /></div>
      <p className="sk-local">Photos stay on this device. They are not synced or in your export.</p></Panel>
  </>;
}

function ProjectDialog({ sk, project, onClose }: { sk: Sk; project: Project | null; onClose: () => void }) {
  const [title, setTitle] = useState(project?.title ?? "");
  const [stage, setStage] = useState<Stage>(project?.stage ?? "building");
  const [outcome, setOutcome] = useState(project?.outcome ?? "");
  const [next, setNext] = useState(project?.next ?? "");
  const { track, index } = taskOf(sk.tracks, "electronics", sk.today);
  return <FormDialog title={project ? "Update project" : "Create project"} ready={!!title.trim()} onClose={onClose}
    save={() => sk.run(() => saveSkill(db, "project.set", { title: title.trim(), stage, outcome: outcome.trim(), next: next.trim(), step: project ? project.step : track ? index : null }, project?.id))}
    remove={project ? { text: "Delete project", ask: `Delete ${project.title}, its log and its photos on this device?`, go: async () => { const ok = await sk.run(() => deleteSkill(db, project.id)); if (ok) { await media.items.where("owner").equals(project.id).delete(); location.hash = hrefs.skill("electronics"); } return ok; } } : undefined}>
    <label>What are you building?<input autoFocus={!project} maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label>Stage<select value={stage} onChange={(e) => setStage(e.target.value as Stage)}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_NAMES[s]}</option>)}</select></label>
    <label>What happened? (optional)<textarea rows={2} maxLength={MAX_NOTE} value={outcome} onChange={(e) => setOutcome(e.target.value)} /></label>
    <label>{stage === "passed" ? "What did you learn? (optional)" : "What will you test next? (optional)"}<textarea rows={2} maxLength={MAX_NOTE} value={next} onChange={(e) => setNext(e.target.value)} /></label>
  </FormDialog>;
}
