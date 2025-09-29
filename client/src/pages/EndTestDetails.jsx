import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

// icons - just using the ones we need
import { ArrowLeft, Upload, Save } from 'lucide-react';

// api + utils
import { pressureTestAPI } from '../services/api';
import { validateImageFile, calculatePressureHoldingTime } from '../utils/helpers';
import { generatePressureTestReport } from '../utils/pdfGenerator';

const EndTestDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  // basic state mgmt
  const [testData, setTestData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // form state (kept together for convenience)
  const [formFields, setFormFields] = useState({
    result: '',
    comments: '',
    pressureHoldingTime: '',
    drawingReferenceNo: ''
  });

  // load test when ID changes
  useEffect(() => {
    loadTestDetails();
  }, [id]);

  const loadTestDetails = async () => {
    try {
      const resp = await pressureTestAPI.getTestById(id);
      const data = resp.data;
      setTestData(data);

      // quick calc for holding time
      const holdTime = calculatePressureHoldingTime(
        data.startDate,
        new Date()
      );

      setFormFields(prev => ({
        ...prev,
        pressureHoldingTime: holdTime
      }));
    } catch (err) {
      console.error('Could not fetch test', err);
      alert('Something went wrong while loading test');
      navigate('/end-test');
    } finally {
      setIsLoading(false);
    }
  };

  // --- handlers for locations ---
  const setEndPressure = (floorIdx, locIdx, value) => {
    const updated = { ...testData };
    updated.floors[floorIdx].locations[locIdx].endPressure = value;
    setTestData(updated);
  };

  const handleImageUpload = (floorIdx, locIdx, file) => {
    try {
      validateImageFile(file); // throws on invalid

      const updated = { ...testData };
      updated.floors[floorIdx].locations[locIdx].endImage = file;

      const reader = new FileReader();
      reader.onload = (e) => {
        updated.floors[floorIdx].locations[locIdx].endImagePreview = e.target.result;
        setTestData({ ...updated }); // clone just in case
      };
      reader.readAsDataURL(file);

      setTestData(updated);
    } catch (err) {
      alert(err.message || 'Invalid image');
    }
  };

  // --- validation before submit ---
  const validateForm = () => {
    if (!testData?.floors) return false;

    for (let f = 0; f < testData.floors.length; f++) {
      const floor = testData.floors[f];
      for (let l = 0; l < floor.locations.length; l++) {
        const loc = floor.locations[l];
        if (!loc.endPressure || Number(loc.endPressure) <= 0) {
          alert(`End pressure missing for ${floor.floorName} - ${loc.locationName}`);
          return false;
        }
        if (!loc.endImage) {
          alert(`End image missing for ${floor.floorName} - ${loc.locationName}`);
          return false;
        }
      }
    }

    if (!formFields.result) {
      alert('Select a result (Accepted/Rejected)');
      return false;
    }

    return true;
  };

  // --- submit handler ---
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const payload = new FormData();

      // mark end datetime for each location
      const finishedFloors = testData.floors.map(f => ({
        ...f,
        locations: f.locations.map(l => ({
          ...l,
          endDateTime: new Date().toISOString(),
          endImage: l.endImage ? 'pending_upload' : null
        }))
      }));

      payload.append('floors', JSON.stringify(finishedFloors));
      payload.append('result', formFields.result);
      payload.append('comments', formFields.comments);
      payload.append('pressureHoldingTime', formFields.pressureHoldingTime);
      payload.append('drawingReferenceNo', formFields.drawingReferenceNo);

      // attach image files separately
      let filesAttached = 0;
      testData.floors.forEach((f, fi) => {
        f.locations.forEach((l, li) => {
          if (l.endImage instanceof File) {
            const key = `floors[${fi}].locations[${li}].endImage`;
            payload.append(key, l.endImage);
            filesAttached++;
          }
        });
      });

      console.log(`Submitting with ${filesAttached} image(s)`);

      // DEBUG: log formdata entries (usually I'd comment this out later)
      for (let [k, v] of payload.entries()) {
        console.log(k, v);
      }

      const resp = await pressureTestAPI.updateTest(id, payload);
      const updated = resp.data;

      alert('Test completed successfully!');

      // generate PDF
      const pdfDoc = await generatePressureTestReport(updated);
      pdfDoc.save(
        `pressure-test-report-${updated.projectName.replace(/\s+/g, '-')}.pdf`
      );

      navigate('/end-test');

    } catch (err) {
      console.error('Error on completion:', err);
      const msg = err.response?.data?.error || err.message || 'Unknown error';
      alert(`Failed to complete test: ${msg}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // --- UI states ---
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="spinner" />
      </div>
    );
  }

  if (!testData) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Test Not Found</h2>
          <button
            onClick={() => navigate('/end-test')}
            className="btn btn-primary"
          >
            Back to Tests
          </button>
        </div>
      </div>
    );
  }

  // --- render actual form ---
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        {/* header */}
        <div className="flex items-center mb-8">
          <button
            onClick={() => navigate('/end-test')}
            className="flex items-center text-gray-600 hover:text-gray-800 mr-4"
          >
            <ArrowLeft className="w-5 h-5 mr-2" /> Back to Tests
          </button>
          <h1 className="text-3xl font-bold text-gray-900">
            Complete Test: {testData.projectName}
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Info */}
          <div className="card p-6">
            <h2 className="text-xl font-semibold mb-4">Test Information</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Project Name
                </label>
                <input
                  type="text"
                  value={testData.projectName}
                  className="input bg-gray-100"
                  readOnly
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Date
                </label>
                <input
                  type="text"
                  value={new Date(testData.startDate).toLocaleString()}
                  className="input bg-gray-100"
                  readOnly
                />
              </div>
            </div>
          </div>

          {/* Floors */}
          {testData.floors.map((floor, fi) => (
            <div key={fi} className="card p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                {floor.floorName}
              </h3>

              <div className="space-y-6">
                {floor.locations.map((loc, li) => (
                  <div key={li} className="bg-gray-50 p-4 rounded-lg">
                    <h4 className="font-medium text-gray-800 mb-4">
                      {loc.locationName}
                    </h4>

                    <div className="grid md:grid-cols-3 gap-4">
                      {/* start pressure */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Start Pressure (kg)
                        </label>
                        <input
                          type="text"
                          value={loc.startPressure}
                          className="input bg-gray-100"
                          readOnly
                        />
                        {loc.startImage && (
                          <div className="mt-2">
                            <img
                              src={loc.startImage}
                              alt="Start"
                              className="image-preview rounded border"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              Start Image
                            </p>
                          </div>
                        )}
                      </div>

                      {/* end pressure */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          End Pressure (kg) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={loc.endPressure || ''}
                          onChange={(e) =>
                            setEndPressure(fi, li, e.target.value)
                          }
                          className="input"
                          placeholder="10"
                          required
                        />
                      </div>

                      {/* end image */}
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          End Image *
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) =>
                            handleImageUpload(fi, li, e.target.files[0])
                          }
                          className="hidden"
                          id={`end-image-${fi}-${li}`}
                        />
                        <label
                          htmlFor={`end-image-${fi}-${li}`}
                          className="btn btn-secondary flex items-center cursor-pointer w-full justify-center"
                        >
                          <Upload className="w-4 h-4 mr-2" />
                          Choose Photo
                        </label>

                        {loc.endImagePreview && (
                          <div className="mt-2">
                            <img
                              src={loc.endImagePreview}
                              alt="End Preview"
                              className="image-preview rounded border"
                            />
                            <p className="text-xs text-gray-500 mt-1">
                              End Image Preview
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* results */}
          <div className="card p-6">
            <h2 className="text-xl font-semibold mb-4">Test Results</h2>

            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pressure Holding Time
                </label>
                <input
                  type="text"
                  value={formFields.pressureHoldingTime}
                  onChange={(e) =>
                    setFormFields({ ...formFields, pressureHoldingTime: e.target.value })
                  }
                  className="input"
                  placeholder="23 Hrs 30 Mins"
                  readOnly
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Drawing Reference No.
                </label>
                <input
                  type="text"
                  value={formFields.drawingReferenceNo}
                  onChange={(e) =>
                    setFormFields({ ...formFields, drawingReferenceNo: e.target.value })
                  }
                  className="input"
                  placeholder="DRG-001"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Result *
              </label>
              <div className="flex gap-4">
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="result"
                    value="accepted"
                    checked={formFields.result === 'accepted'}
                    onChange={(e) =>
                      setFormFields({ ...formFields, result: e.target.value })
                    }
                    className="mr-2"
                  />
                  Accepted
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="result"
                    value="rejected"
                    checked={formFields.result === 'rejected'}
                    onChange={(e) =>
                      setFormFields({ ...formFields, result: e.target.value })
                    }
                    className="mr-2"
                  />
                  Rejected
                </label>
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Comments
              </label>
              <textarea
                value={formFields.comments}
                onChange={(e) =>
                  setFormFields({ ...formFields, comments: e.target.value })
                }
                className="input"
                rows="3"
                placeholder="Additional comments..."
              />
            </div>
          </div>

          {/* submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full btn btn-success flex items-center justify-center text-lg py-4"
          >
            {isSubmitting ? (
              <div className="spinner mr-2" />
            ) : (
              <Save className="w-5 h-5 mr-2" />
            )}
            {isSubmitting ? 'Completing Test...' : 'Complete Test & Generate Report'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default EndTestDetails;
