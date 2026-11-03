/**
 * Base Abstract Creative Asset Provider
 */
class BaseAssetProvider {
  constructor(key, name, supportedTypes = []) {
    this.key = key;
    this.name = name;
    this.supportedTypes = supportedTypes;
  }

  async search({ search, category, page = 1, limit = 24, orientation }) {
    throw new Error(`search() not implemented for provider ${this.key}`);
  }

  async getDetails(id) {
    throw new Error(`getDetails() not implemented for provider ${this.key}`);
  }
}

module.exports = BaseAssetProvider;

