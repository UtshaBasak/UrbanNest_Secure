/**
 * Remove the plain-text copy of every field that has an encrypted copy.
 *
 * Records written before encryption existed may hold fields that are not
 * encrypted yet. Their plain text is the only copy, so it must stay until the
 * migration encrypts it. The check runs inside the update itself, so it always
 * looks at what is really stored.
 *
 * @param {import('mongodb').Collection} collection
 * @param {*} id document _id
 * @param {string[]} fields names of fields stored as `<name>Encrypted`
 * @param {Object<string, string[]>} groups fields that hold several values, and
 *   the encrypted fields that must all exist before the group can go
 */
export function wipeEncryptedPlaintext(collection, id, fields, groups = {}) {
  const isStored = (name) => ({ $gt: [{ $ifNull: [`$${name}Encrypted`, ''] }, ''] });
  const removeWhen = (condition, field) => ({ $cond: [condition, '$$REMOVE', `$${field}`] });

  const changes = {};
  for (const field of fields) changes[field] = removeWhen(isStored(field), field);
  for (const [field, parts] of Object.entries(groups)) {
    changes[field] = removeWhen({ $and: parts.map(isStored) }, field);
  }
  return collection.updateOne({ _id: id }, [{ $set: changes }]);
}
