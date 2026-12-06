"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/forms/ActionForm";
import { saveLegalAction, saveListAction } from "@/app/admin/actions";
import { Repeater } from "./Repeater";
import type { Faq, LegalPage, Testimonial } from "@/lib/domain";

export function FaqEditor({ initial }: { initial: Faq[] }) {
  const [items, setItems] = useState(initial.map(({ id, question, answer }) => ({ id, question, answer })));
  return (
    <ActionForm action={saveListAction} success="FAQs saved." className="space-y-4">
      {() => (
        <>
          <input type="hidden" name="kind" value="faqs" />
          <input type="hidden" name="items" value={JSON.stringify(items)} />
          <Repeater label="Questions" items={items} onChange={setItems} blank={{ id: "", question: "", answer: "" }} max={30} fields={[{ key: "question", label: "Question", wide: true }, { key: "answer", label: "Answer", type: "textarea", wide: true }]} />
          <SubmitButton>Save FAQs</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function TestimonialEditor({ initial }: { initial: Testimonial[] }) {
  const [items, setItems] = useState(initial.map(({ id, quote, name, company, published }) => ({ id, quote, name, company: company ?? "", published })));
  return (
    <ActionForm action={saveListAction} success="Testimonials saved." className="space-y-4">
      {() => (
        <>
          <input type="hidden" name="kind" value="testimonials" />
          <input type="hidden" name="items" value={JSON.stringify(items)} />
          <p className="t-small">Add only real quotes from customers who agreed to be named. Unpublished ones stay hidden.</p>
          <Repeater label="Testimonials" items={items} onChange={setItems} blank={{ id: "", quote: "", name: "", company: "", published: false }} max={20} fields={[{ key: "quote", label: "Quote", type: "textarea", wide: true }, { key: "name", label: "Name" }, { key: "company", label: "Company" }, { key: "published", label: "Published", type: "checkbox" }]} />
          <SubmitButton>Save testimonials</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function LegalEditor({ page }: { page: LegalPage }) {
  return (
    <ActionForm action={saveLegalAction} success="Page published." className="space-y-4">
      {() => (
        <>
          <input type="hidden" name="slug" value={page.slug} />
          <div><label className="label" htmlFor={`lg-${page.slug}-t`}>Title</label><input id={`lg-${page.slug}-t`} name="title" className="input" defaultValue={page.title} /></div>
          <div>
            <label className="label" htmlFor={`lg-${page.slug}-b`}>Body</label>
            <textarea id={`lg-${page.slug}-b`} name="body" className="input t-mono !text-sm" rows={14} defaultValue={page.body} />
            <p className="hint">## for headings, blank line between paragraphs, - for lists, **bold**, *italic*, [link](https://…).</p>
          </div>
          <SubmitButton>Publish {page.title.toLowerCase()}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
