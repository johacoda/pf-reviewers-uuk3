// The confidentiality agreement and its signature form. The wording comes from Agreement.gs.
import { element } from './dom.js';

export function agreementText(agreement) {
  const box = element('div', 'agreement');
  box.tabIndex = 0;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', agreement.title);
  box.append(element('p', '', agreement.intro));

  const list = element('ol');
  agreement.clauses.forEach(clause => {
    const item = element('li');
    item.append(element('b', '', clause.heading), element('p', '', clause.text));
    list.append(item);
  });
  box.append(list, element('p', 'agreement-version', 'Version: ' + agreement.version));
  return box;
}

// Returns the fields to add to a form, and a function that reads them.
export function signatureFields(agreement) {
  const fields = element('div', 'signature');

  const nameLabel = element('label', '', 'Type your full name to sign');
  nameLabel.htmlFor = 'signed-name';
  const nameInput = element('input', 'pako-input signed-name');
  nameInput.id = 'signed-name';
  nameInput.autocomplete = 'name';
  nameInput.minLength = 3;
  nameInput.maxLength = 80;
  nameInput.required = true;

  const agreeLabel = element('label', 'agree');
  const agreeBox = element('input');
  agreeBox.type = 'checkbox';
  agreeBox.id = 'agree';
  agreeBox.required = true;
  agreeLabel.append(agreeBox, element('span', '', 'I\'ve read this agreement and I agree to it.'));

  fields.append(nameLabel, nameInput, agreeLabel);
  const read = () => ({ signedName: nameInput.value.trim(), agreed: agreeBox.checked, version: agreement.version });
  return { fields, read };
}
