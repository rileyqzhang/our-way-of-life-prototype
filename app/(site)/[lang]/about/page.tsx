import type { Metadata } from "next";
import Image from "next/image";
import { StoryPortable } from "@/components/story/StoryPortable";
import { ui } from "@/lib/content/copy";
import { getAboutPage, getTeamMembers } from "@/lib/content/team";
import { localizedBlocks } from "@/lib/content/story-segments";
import { pick } from "@/lib/content/text";
import { readLang } from "@/lib/i18n/request";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = await readLang(params);
  const page = await getAboutPage();
  return { title: pick(page.title, lang) || ui[lang].story.team };
}

function ProfileLink({ href, label, opensInNewTab }: { href: string; label: string; opensInNewTab: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="home-text-link">
      {label} <span aria-hidden="true">↗</span>
      <span className="visuallyHidden">{opensInNewTab}</span>
    </a>
  );
}

export default async function AboutPage({ params }: { params: Promise<{ lang: string }> }) {
  const lang = await readLang(params);
  const [page, members] = await Promise.all([getAboutPage(), getTeamMembers()]);
  const leads = members.filter((member) => member.isLead);
  const others = members.filter((member) => !member.isLead);
  const opensInNewTab = { en: "(opens in a new tab)", es: "(se abre en una pestaña nueva)", zh: "（在新标签页打开）" }[lang];

  return (
    <main className="archive-team">
      <div className="home-container teamPage">
        <header className="teamPageHeader">
          <p className="home-eyebrow teamPageEyebrow">
            <span aria-hidden="true" />
            {pick(page.eyebrow, lang)}
          </p>
          <h1>{pick(page.title, lang)}</h1>
        </header>

        {leads.map((member) => {
          const role = pick(member.role, lang);
          const bio = localizedBlocks(member.bio, lang);
          const linkLabel = pick(member.websiteLabel, lang) || member.websiteUrl || "";
          const photoAlt = pick(member.photo?.alt, lang) || member.name;
          return (
            <article key={member.id} aria-labelledby={`team-${member.id}`} className="teamLead">
              {member.photo ? (
                <div className="home-photo-mat teamLeadPhoto">
                  <Image
                    src={member.photo.src}
                    alt={photoAlt}
                    width={member.photo.width}
                    height={member.photo.height}
                    className="teamLeadImage"
                    sizes="(max-width: 700px) 80vw, 320px"
                  />
                </div>
              ) : null}
              <div className="teamLeadCopy">
                <h2 id={`team-${member.id}`}>{member.name}</h2>
                {role ? <p className="teamRole">{role}</p> : null}
                {bio.length ? (
                  <div className="teamBio">
                    <StoryPortable value={bio} />
                  </div>
                ) : null}
                {member.websiteUrl && linkLabel ? <ProfileLink href={member.websiteUrl} label={linkLabel} opensInNewTab={opensInNewTab} /> : null}
              </div>
            </article>
          );
        })}

        <div className="teamGrid">
          {others.map((member) => {
            const role = pick(member.role, lang);
            const bio = localizedBlocks(member.bio, lang);
            const linkLabel = pick(member.websiteLabel, lang) || member.websiteUrl || "";
            const anchor = `team-${member.id}`;
            return (
              <article key={member.id} aria-labelledby={anchor} className="teamMember">
                <h2 id={anchor}>{member.name}</h2>
                {role ? <p className="teamRole">{role}</p> : null}
                {bio.length ? (
                  <div className="teamBio">
                    <StoryPortable value={bio} />
                  </div>
                ) : null}
                {member.websiteUrl && linkLabel ? <ProfileLink href={member.websiteUrl} label={linkLabel} opensInNewTab={opensInNewTab} /> : null}
              </article>
            );
          })}
        </div>
      </div>
    </main>
  );
}
