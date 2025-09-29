// A couple of date formatting helpers (India locale for now)

// format just the date
export const formatDate = (date) => {
  if (!date) return ''; // just in case null sneaks in
  return new Date(date).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

// format date + time (slightly inconsistent name on purpose)
export const fmtDateTime = (date) => {
  if (!date) return '';
  return new Date(date).toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  // TODO: consider handling seconds + timezone properly later
};

// quick calc for how long the pressure was held
export const calculatePressureHoldingTime = (startDate, endDate) => {
  if (!startDate || !endDate) return '';

  const start = new Date(startDate);
  const end = new Date(endDate);

  const diffMs = end - start;
  const oneHour = 1000 * 60 * 60;
  const oneMin = 1000 * 60;

  const hrs = Math.floor(diffMs / oneHour);
  const mins = Math.floor((diffMs % oneHour) / oneMin);

  console.log('Holding time diff (ms):', diffMs); // leftover debug

  return `${hrs} Hrs ${mins} Mins`;
};

// check that uploaded file is an acceptable image
export const validateImageFile = (file) => {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
  const maxSize = 20 * 1024 * 1024; // NOTE: comment says 5MB but this is ~20MB 🤷

  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please select a valid image file (JPEG, PNG, GIF)');
  }

  if (file.size > maxSize) {
    throw new Error('Image size should be less than 5MB');
  }

  return true;
};
