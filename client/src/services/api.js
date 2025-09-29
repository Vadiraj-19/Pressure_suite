import axios from 'axios';

// NOTE: pulling from env but keeping fallback handy for local testing
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const axiosInstance = axios.create({
  baseURL: API_BASE_URL, // just for clarity
});

// TODO: might want to add interceptors here later for auth tokens etc.

// Pressure Test API calls
export const pressureTestAPI = {
  // Fetch all saved tests (including completed ones)
  getAllTests: () => axiosInstance.get('/api/pressure-tests'),

  // Get tests that are still ongoing
  getOngoingTests: () => {
    console.log('Fetching ongoing tests...'); // debugging leftover
    return axiosInstance.get('/api/pressure-tests/ongoing');
  },

  // Load a single test by its ID
  getTestById: (id) => axiosInstance.get(`/api/pressure-tests/${id}`),

  // Create a brand new pressure test
  createTest: (formData) =>
    axiosInstance.post('/api/pressure-tests', formData, {
      headers: {
        'Content-Type': 'multipart/form-data', // not sure if this is always needed?
      },
    }),

  // Update an existing test (used when ending a test)
  updateTest: (id, formData) =>
    axiosInstance.put(`/api/pressure-tests/${id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }),

  // Delete a test permanently
  deleteTest: (id) => axiosInstance.delete(`/api/pressure-tests/${id}`),
};

export default axiosInstance;
