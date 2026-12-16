import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { contact } from '../../content/contact.js';
import { fillTokens, isComplete } from '../../utils/fillTokens';
import { isEmail } from '../../utils/validators';
import { useToast } from '../../hooks/useToast';
import { usePageTitle } from '../../hooks/usePageTitle';

function AddressCard({ title, token }) {
  const toast = useToast();
  const shown = fillTokens(token);
  const ready = isComplete(token);

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown);
      toast(contact.toast.copied);
    } catch {
      toast(contact.toast.copyFailed);
    }
  }

  return (
    <Card>
      <h2 className="text-lg">{title}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="break-all rounded-sm bg-alt px-2 py-1 font-mono text-sm">{shown}</code>
        {ready && (
          <Button variant="ghost" size="sm" onClick={copy}>
            {contact.labels.copy}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function ContactPage() {
  usePageTitle('Contact us');
  const toast = useToast();
  const [params] = useSearchParams();
  const requested = params.get('topic');
  const [form, setForm] = useState({
    name: '',
    email: '',
    topic: contact.topics.includes(requested) ? requested : contact.topics[0],
    message: '',
  });
  const [errors, setErrors] = useState({});

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  function onSubmit(event) {
    event.preventDefault();
    const next = {};
    if (!isEmail(form.email)) next.email = contact.errors.email;
    if (form.message.trim().length < 10) next.message = contact.errors.message;
    setErrors(next);
    if (Object.keys(next).length) return;
    toast(contact.toast.notConnected);
  }

  return (
    <>
      <PageHeader eyebrow={contact.eyebrow} title={contact.title} subtitle={contact.subtitle} />
      <Container className="grid items-start gap-5 pb-14 md:grid-cols-[1.3fr_1fr]">
        <Card as="form" onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="contact-name" label={contact.labels.name} autoComplete="name" value={form.name} onChange={set('name')} />
            <Input
              id="contact-email"
              type="email"
              label={contact.labels.email}
              autoComplete="email"
              value={form.email}
              onChange={set('email')}
              error={errors.email}
            />
          </div>
          <Select id="contact-topic" label={contact.labels.topic} value={form.topic} onChange={set('topic')}>
            {contact.topics.map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </Select>
          <Textarea
            id="contact-message"
            label={contact.labels.message}
            value={form.message}
            onChange={set('message')}
            error={errors.message}
          />
          <div>
            <Button type="submit">{contact.labels.send}</Button>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <AddressCard title={contact.labels.emailCard} token="{{contact.supportEmail}}" />
          <AddressCard title={contact.labels.privacyCard} token="{{contact.privacyEmail}}" />
          <AddressCard title={contact.labels.phoneCard} token="{{contact.phone}}" />
        </div>
      </Container>
    </>
  );
}
