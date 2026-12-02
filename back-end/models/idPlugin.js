/**
 * Every model uses this. JSON gets a string id.
 * The password hash is removed when a user document is sent.
 */

function idPlugin(schema) {
  schema.set("toJSON", {
    virtuals: true,
    versionKey: false,
    transform(doc, ret) {
      ret.id = doc._id.toString();
      delete ret._id;
      delete ret.passwordHash;
    },
  });
}

module.exports = idPlugin;
