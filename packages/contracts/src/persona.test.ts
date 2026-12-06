import { describe, expect, it } from 'vitest';
import { PersonaRoleSchema, PersonaSchema } from './persona.js';

const client = {
  id: 'persona-farzana',
  name: 'Farzana Akter',
  email: 'farzana@kanchanbakehouse.example',
  role: 'client',
  organisationIds: ['org-kanchan-bake-house', 'org-kanchan-catering'],
};
const operator = {
  id: 'persona-tanvir',
  name: 'Tanvir Hasan',
  email: 'tanvir@alias.example',
  role: 'operator',
  organisationIds: [],
};

describe('PersonaSchema', () => {
  describe('happy paths', () => {
    it('accepts a client with two organisations', () => {
      expect(PersonaSchema.parse(client)).toEqual(client);
    });

    it('accepts an operator and an admin with no organisations', () => {
      expect(PersonaSchema.safeParse(operator).success).toBe(true);
      expect(PersonaSchema.safeParse({ ...operator, role: 'admin' }).success).toBe(true);
    });
  });

  describe('edge cases', () => {
    it('lists exactly the three roles', () => {
      expect(PersonaRoleSchema.options).toEqual(['client', 'operator', 'admin']);
    });

    it('accepts a client with one organisation', () => {
      expect(PersonaSchema.safeParse({ ...client, organisationIds: ['org-a'] }).success).toBe(true);
    });
  });

  describe('error cases', () => {
    it.each([
      ['a client with no organisation', { ...client, organisationIds: [] }],
      ['an operator who belongs to an organisation', { ...operator, organisationIds: ['org-a'] }],
      ['an invalid email', { ...client, email: 'farzana' }],
      ['an unknown role', { ...client, role: 'owner' }],
      ['a blank name', { ...client, name: '' }],
    ])('rejects %s', (_label, value) => {
      expect(PersonaSchema.safeParse(value).success).toBe(false);
    });
  });
});
