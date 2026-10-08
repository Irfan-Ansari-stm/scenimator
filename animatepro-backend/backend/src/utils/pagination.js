function parsePagination(query, { defaultLimit = 25, maxLimit = 100 } = {}) {
  let limit = parseInt(query.limit, 10);
  let page = parseInt(query.page, 10);
  if (!Number.isFinite(limit) || limit <= 0) limit = defaultLimit;
  if (limit > maxLimit) limit = maxLimit;
  if (!Number.isFinite(page) || page <= 0) page = 1;
  const offset = (page - 1) * limit;
  return { limit, page, offset };
}

function paginatedResponse(rows, { page, limit }, total) {
  return {
    data: rows,
    pagination: {
      page,
      limit,
      total: total !== undefined ? Number(total) : undefined,
      totalPages: total !== undefined ? Math.ceil(Number(total) / limit) : undefined,
    },
  };
}

module.exports = { parsePagination, paginatedResponse };
