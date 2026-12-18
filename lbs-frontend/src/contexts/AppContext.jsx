
import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef
} from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

const AppContext = createContext(undefined);

export const AppProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();

  const [bookings, setBookings] = useState([]);
  const [venues, setVenues] = useState([]);
  const [users, setUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [equipmentRequests, setEquipmentRequests] = useState([]);
  const [compromiseRequests, setCompromiseRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Prevent older requests from overwriting
  // data belonging to another login session.
  const loadVersion = useRef(0);

  const clearData = useCallback(() => {
    setBookings([]);
    setVenues([]);
    setUsers([]);
    setNotifications([]);
    setEquipmentRequests([]);
    setCompromiseRequests([]);
  }, []);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');

  const sessionKey = isAuthenticated && user
    ? JSON.stringify([user.id, user.role])
    : 'anonymous';

  const [loadedSession, setLoadedSession] = useState(null);

  const activeSession = useRef(null);

  const loadData = useCallback(async () => {

    const version = ++loadVersion.current;

    const isNewSession =
      activeSession.current !== sessionKey;

    if (isNewSession) {

      activeSession.current = sessionKey;

      clearData();

      setLoading(true);
      setLoadedSession(null);
    }

    setRefreshError('');

    if (!isAuthenticated || !user) {

      clearData();

      setLoadedSession(sessionKey);
      setLoading(false);
      setRefreshing(false);

      return { ok: true, failedEndpoints: [] };
    }

    setRefreshing(true);

    const failedEndpoints = [];

    try {

      const canReadCompromise = [
        'faculty',
        'admin'
      ].includes(user.role);

      const isAdmin = user.role === 'admin';

      const endpoints = [
        '/venues',
        '/bookings',
        '/notifications',
        '/equipment-requests',
        '/compromise-requests',
        '/users'
      ];

      const requests = [
        api.get('/venues'),
        api.get('/bookings'),
        api.get('/notifications'),
        api.get('/equipment-requests'),

        canReadCompromise
          ? api.get('/compromise-requests')
          : Promise.resolve([]),

        isAdmin
          ? api.get('/users')
          : Promise.resolve([])
      ];

      const results = await Promise.allSettled(requests);

      // Ignore older refresh responses.

      if (version !== loadVersion.current) {

        return {
          ok: false,
          superseded: true,
          failedEndpoints: []
        };
      }

      const setters = [
        setVenues,
        setBookings,
        setNotifications,
        setEquipmentRequests,
        setCompromiseRequests,
        setUsers
      ];

      results.forEach((result, index) => {

        if (
          result.status === 'fulfilled' &&
          Array.isArray(result.value)
        ) {

          setters[index](result.value);

        } else {

          failedEndpoints.push(endpoints[index]);

          console.warn(
            'Failed to refresh:',
            endpoints[index]
          );

          // Retain previously loaded data on
          // temporary network/server failures.
          // Clear data when access is denied.

          if (
            result.status === 'rejected' &&
            [401, 403].includes(result.reason?.status)
          ) {
            setters[index]([]);
          }
        }
      });

      if (failedEndpoints.length > 0) {

        setRefreshError(
          'Some application data could not be refreshed. ' +
          'Displayed information may be incomplete or outdated.'
        );
      }

      return {
        ok: failedEndpoints.length === 0,
        failedEndpoints
      };

    } catch (error) {

      if (version !== loadVersion.current) {

        return {
          ok: false,
          superseded: true,
          failedEndpoints: []
        };
      }

      console.error(
        'Application data refresh failed:',
        error
      );

      setRefreshError(
        'Unable to refresh application data. Please try again.'
      );

      return {
        ok: false,
        failedEndpoints: ['application-data']
      };

    } finally {

      if (version === loadVersion.current) {

        setLoadedSession(sessionKey);
        setLoading(false);
        setRefreshing(false);
      }
    }

  }, [
    isAuthenticated,
    user?.id,
    user?.role,
    sessionKey,
    clearData
  ]);

  useEffect(() => {

    loadData();

    return () => {
      loadVersion.current += 1;
    };

  }, [loadData]);




  const createBooking = useCallback(async (data) => {
    const created = await api.post(
      '/bookings',
      data
    );

    setBookings(prev => [
      created,
      ...prev
    ]);

    return created;
  }, []);

  const cancelBooking = useCallback(
    async (bookingId) => {

      // Only faculty and administrators may
      // initiate booking cancellation.

      if (
        !isAuthenticated ||
        !['faculty', 'admin'].includes(user?.role)
      ) {
        throw new Error(
          'Only faculty or administrators can cancel bookings.'
        );
      }

      // Validate booking ID.

      if (
        typeof bookingId !== 'string' ||
        !bookingId.trim() ||
        bookingId.length > 150
      ) {
        throw new Error('Invalid booking ID.');
      }

      const normalizedId = bookingId.trim();

      const booking = bookings.find(
        item => item.id === normalizedId
      );

      if (!booking) {
        throw new Error(
          'Booking not found. Please refresh and try again.'
        );
      }

      // Faculty may cancel only their own bookings.

      if (
        user.role !== 'admin' &&
        booking.facultyId !== user.id
      ) {
        throw new Error(
          'You can only cancel your own bookings.'
        );
      }

      // Match backend active booking statuses.

      if (
        !['pending', 'approved', 'confirmed'].includes(
          booking.status
        )
      ) {
        throw new Error(
          'Only active bookings can be cancelled.'
        );
      }

      const version = loadVersion.current;

      // Backend performs the cancellation transaction
      // and independently validates all permissions.

      const updated = await api.put(
        `/bookings/${encodeURIComponent(normalizedId)}/cancel`,
        {}
      );

      // Ignore responses belonging to outdated loads.

      if (version !== loadVersion.current) {
        return updated;
      }

      // Apply the committed booking response immediately.

      setBookings(prev =>
        prev.map(item =>
          item.id === normalizedId
            ? { ...item, ...updated }
            : item
        )
      );

      // Reload authoritative data using the existing
      // role-aware, non-disruptive refresh function.

      // A refresh failure must not turn a successful
      // cancellation into a reported mutation failure.

      try {

        const refreshResult = await loadData();

        if (
          !refreshResult?.ok &&
          !refreshResult?.superseded
        ) {
          console.warn(
            'Booking cancelled, but some data could not be refreshed.'
          );
        }

      } catch (refreshError) {

        console.warn(
          'Booking cancelled, but refresh failed:',
          refreshError
        );
      }

      return updated;
    },

    [
      isAuthenticated,
      user?.id,
      user?.role,
      bookings,
      loadData
    ]
  );


  const approveBooking = useCallback(async (bookingId) => {
    const updated = await api.put(
      `/bookings/${bookingId}/approve`,
      {}
    );

    setBookings(prev =>
      prev.map(booking =>
        booking.id === bookingId
          ? updated
          : booking
      )
    );

    return updated;
  }, []);

  const rejectBooking = useCallback(async (
    bookingId,
    reason = ''
  ) => {
    const updated = await api.put(
      `/bookings/${bookingId}/reject`,
      { reason }
    );

    setBookings(prev =>
      prev.map(booking =>
        booking.id === bookingId
          ? updated
          : booking
      )
    );

    return updated;
  }, []);

  const addVenue = useCallback(async (data) => {
    const created = await api.post(
      '/venues',
      data
    );

    setVenues(prev => [
      ...prev,
      created
    ]);

    return created;
  }, []);

  const updateVenue = useCallback(async (
    venueId,
    data
  ) => {
    const updated = await api.put(
      `/venues/${venueId}`,
      data
    );

    setVenues(prev =>
      prev.map(venue =>
        venue.id === venueId
          ? updated
          : venue
      )
    );

    return updated;
  }, []);

  const deleteVenue = useCallback(async (venueId) => {
    const result = await api.delete(
      `/venues/${venueId}`
    );

    setVenues(prev =>
      prev.filter(venue =>
        venue.id !== venueId
      )
    );

    return result;
  }, []);

  const getVenueStatus = useCallback(
    (venueId) => {
      const venue = venues.find(
        item => item.id === venueId
      );

      return venue?.status || 'available';
    },
    [venues]
  );

  const addUser = useCallback(async (data) => {
    const created = await api.post(
      '/users',
      data
    );

    setUsers(prev => [
      ...prev,
      created
    ]);

    return created;
  }, []);

  const updateUser = useCallback(async (
    userId,
    data
  ) => {
    const updated = await api.put(
      `/users/${userId}`,
      data
    );

    setUsers(prev =>
      prev.map(item =>
        item.id === userId
          ? updated
          : item
      )
    );

    return updated;
  }, []);

  const deleteUser = useCallback(async (userId) => {
    const result = await api.delete(
      `/users/${userId}`
    );

    setUsers(prev =>
      prev.filter(item =>
        item.id !== userId
      )
    );

    return result;
  }, []);

  const addNotification = useCallback(async (data) => {
    const created = await api.post(
      '/notifications',
      data
    );

    setNotifications(prev => [
      created,
      ...prev
    ]);

    return created;
  }, []);

  const markNotificationRead = useCallback(async (
    notificationId
  ) => {
    const updated = await api.put(
      `/notifications/${notificationId}/read`,
      {}
    );

    setNotifications(prev =>
      prev.map(notification =>
        notification.id === notificationId
          ? {
              ...notification,
              read: true
            }
          : notification
      )
    );

    return updated;
  }, []);

  const markAllRead = useCallback(async (userId) => {
    const result = await api.put(
      '/notifications/read-all',
      {}
    );

    setNotifications(prev =>
      prev.map(notification =>
        notification.userId === userId
          ? {
              ...notification,
              read: true
            }
          : notification
      )
    );

    return result;
  }, []);

  const createEquipmentRequest = useCallback(
    async (data) => {
      const created = await api.post(
        '/equipment-requests',
        data
      );

      setEquipmentRequests(prev => [
        created,
        ...prev
      ]);

      return created;
    },
    []
  );

  const updateEquipmentRequest = useCallback(
    async (requestId, status, notes) => {

      // Only support staff and administrators
      // may update equipment request status.

      if (
        !isAuthenticated ||
        !['staff', 'admin'].includes(user?.role)
      ) {
        throw new Error(
          'Only support staff and administrators can update equipment requests.'
        );
      }

      // Validate request ID.

      if (
        typeof requestId !== 'string' ||
        !requestId.trim() ||
        requestId.length > 150
      ) {
        throw new Error(
          'Invalid equipment request ID.'
        );
      }

      // Cancelled status is controlled by
      // the backend booking cancellation workflow.

      if (
        !['acknowledged', 'ready'].includes(status)
      ) {
        throw new Error(
          'Invalid equipment request status.'
        );
      }

      // Validate optional notes.

      if (
        notes !== undefined &&
        (
          typeof notes !== 'string' ||
          notes.length > 2000
        )
      ) {
        throw new Error(
          'Equipment notes must be 2000 characters or fewer.'
        );
      }

      const version = loadVersion.current;

      // Preserve existing notes unless new
      // notes are explicitly provided.

      const payload = {
        status,
        ...(notes !== undefined
          ? { notes: notes.trim() }
          : {})
      };

      // Backend independently validates authorization,
      // booking consistency and status transitions.

      const updated = await api.put(
        `/equipment-requests/${encodeURIComponent(requestId)}`,
        payload
      );

      // Ignore outdated state updates.

      if (version !== loadVersion.current) {
        return updated;
      }

      // Apply the successful API response immediately.

      setEquipmentRequests(prev =>
        prev.map(request =>
          request.id === requestId
            ? updated
            : request
        )
      );

      // Refresh authoritative equipment and
      // notifications independently.

      const results = await Promise.allSettled([
        api.get('/equipment-requests'),
        api.get('/notifications')
      ]);

      if (version !== loadVersion.current) {
        return updated;
      }

      const setters = [
        setEquipmentRequests,
        setNotifications
      ];

      const endpoints = [
        '/equipment-requests',
        '/notifications'
      ];

      results.forEach((result, index) => {

        if (
          result.status === 'fulfilled' &&
          Array.isArray(result.value)
        ) {

          setters[index](result.value);

        } else {

          // The mutation already succeeded.
          // Do not report it as a failed update.

          console.warn(
            'Equipment update saved, but refresh failed:',
            endpoints[index]
          );
        }
      });

      return updated;
    },

    [isAuthenticated, user?.id, user?.role]
  );


  const createCompromiseRequest = useCallback(
    async (data) => {
      const created = await api.post(
        '/compromise-requests',
        data
      );

      setCompromiseRequests(prev => [
        created,
        ...prev
      ]);

      return created;
    },
    []
  );


const respondCompromiseRequest = useCallback(
  async (requestId, status) => {

    // Only administrators can approve or decline transfers.
    if (!isAuthenticated || user?.role !== 'admin') {
      throw new Error(
        'Only administrators can approve or decline transfer requests.'
      );
    }

    // Validate request ID.
    if (
      typeof requestId !== 'string' ||
      !requestId.trim() ||
      requestId.length > 150
    ) {
      throw new Error('Invalid transfer request ID.');
    }

    // Validate allowed status values.
    if (!['accepted', 'declined'].includes(status)) {
      throw new Error('Invalid transfer request status.');
    }

    const version = loadVersion.current;

    // Backend performs the actual booking ownership transfer.
    const updated = await api.put(
      `/compromise-requests/${encodeURIComponent(requestId)}`,
      { status }
    );

    // Ignore state updates from an outdated session.
    if (version !== loadVersion.current) {
      return updated;
    }

    // Update the successful request immediately.
    setCompromiseRequests(prev =>
      prev.map(request =>
        request.id === requestId
          ? { ...request, ...updated, status }
          : request
      )
    );

    // Refresh authoritative data independently.
    // A failed refresh must not report a successful
    // transfer as a failed transfer.
    const results = await Promise.allSettled([
      api.get('/bookings'),
      api.get('/compromise-requests'),
      api.get('/notifications'),
      api.get('/equipment-requests')
    ]);

    if (version !== loadVersion.current) {
      return updated;
    }

    const setters = [
      setBookings,
      setCompromiseRequests,
      setNotifications,
      setEquipmentRequests
    ];

    const endpoints = [
      '/bookings',
      '/compromise-requests',
      '/notifications',
      '/equipment-requests'
    ];

    results.forEach((result, index) => {
      if (
        result.status === 'fulfilled' &&
        Array.isArray(result.value)
      ) {
        setters[index](result.value);
      } else {
        console.warn(
          'Transfer decision saved, but refresh failed:',
          endpoints[index]
        );
      }
    });

    return updated;
  },
  [isAuthenticated, user?.id, user?.role]
);


  if (loading || loadedSession !== sessionKey) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">

        <div className="text-center space-y-3">

          <div className="h-8 w-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />

          <p className="text-sm text-muted-foreground">
            Loading...
          </p>

        </div>

      </div>
    );
  }

  return (
    <AppContext.Provider
      value={{
        bookings,
        venues,
        users,
        notifications,
        equipmentRequests,
        compromiseRequests,

        loading,
        refreshing,
        refreshError,
        loadData,

        createBooking,
        cancelBooking,
        approveBooking,
        rejectBooking,

        addVenue,
        updateVenue,
        deleteVenue,
        getVenueStatus,

        addUser,
        updateUser,
        deleteUser,

        addNotification,
        markNotificationRead,
        markAllRead,

        createEquipmentRequest,
        updateEquipmentRequest,

        createCompromiseRequest,
        respondCompromiseRequest
      }}
    >
      {refreshError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 bg-warning/10 border-b border-warning/30 text-sm"
        >
          <p className="text-foreground">
            {refreshError}
          </p>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadData()}
            className="font-medium underline text-primary disabled:opacity-50"
          >
            {refreshing ? 'Refreshing...' : 'Retry'}
          </button>
        </div>
      )}

      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error(
      'useApp must be used within AppProvider'
    );
  }

  return context;
};
